/**
 * Start one child Agent for the Session that dispatched the line.
 *
 * Every decision this half makes is a refusal with a reason or one activation
 * call: the manager owns depth, capacity, lifecycle, and the completion notice
 * the parent receives, so nothing here caches or tracks a child.
 */
import { SubagentError } from '@deepseek-ai/dsh-subagent'
import type { SubagentRuntime } from '@deepseek-ai/dsh-subagent'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { AgentLineRequest } from './agent-line.ts'

/** Outcome the command registry records for one invocation. */
export type AgentLineResult =
  | { readonly kind: 'success'; readonly text: string }
  | { readonly kind: 'error'; readonly text: string }

/** The subagent service slice the Host half calls: activation plus provider lookup by name. */
export type SubagentStarter = Pick<SubagentRuntime, 'startActivation' | 'getProvider'>

/** Everything one activation needs besides the parsed request. */
export interface StartInput {
  readonly subagents: SubagentStarter
  /** Exact live agent that dispatched the command; the manager authorizes against it. */
  readonly parent: Agent
  /** Cancellation owned by the dispatching UI request. */
  readonly signal: AbortSignal
  /** Registered backend to start the child on. */
  readonly provider: string
}

/**
 * Start one child and describe what happened.
 *
 * Failure text stays in English: these lines report a Host refusal to whoever
 * dispatched the command, and the product's error surface is not localized.
 * @param input - the service, the parent, and the backend.
 * @param request - the parsed task and options.
 * @returns the command outcome: admitted, or the refusal with its reason.
 */
export async function startSubagent(input: StartInput, request: AgentLineRequest): Promise<AgentLineResult> {
  try {
    const activation = await input.subagents.startActivation({
      provider: input.provider,
      label: request.label,
      parent: input.parent,
      prompt: [{ type: 'text', text: request.task }],
      ...request.preset === undefined ? {} : { agentPreset: request.preset },
      signal: input.signal,
      // Parent delivery is what makes the child's completion reach the
      // Session that asked for it instead of only a caller holding the promise.
      delivery: 'parent',
    })
    return { kind: 'success', text: admittedText(request, activation.childId, input.provider) }
  } catch (error: unknown) {
    return { kind: 'error', text: refusalText(error, request) }
  }
}

/**
 * Describe an admitted activation.
 * @param request - the parsed request.
 * @param childId - the identity the manager allocated.
 * @param provider - the backend that now owns the child.
 * @returns the one-line report.
 */
function admittedText(request: AgentLineRequest, childId: string, provider: string): string {
  const preset = request.preset === undefined ? '' : ' on preset "' + request.preset + '"'
  const inherited = request.inheritContext === true ? ', inheriting this conversation' : ''
  return 'Started subagent "' + request.label + '"' + preset + ' (' + provider + inherited + ', ' + childId + ').'
}

/**
 * Turn one failure into a sentence the dispatcher can act on.
 * @param error - whatever the service threw.
 * @param request - the request that was refused, for the preset case.
 * @returns the refusal line.
 */
function refusalText(error: unknown, request: AgentLineRequest): string {
  if (error instanceof SubagentError) {
    switch (error.code) {
      case 'ACTIVATION_LIMIT_REACHED':
        return 'No subagent was started: the active-subagent limit is reached. Stop or finish one first.'
      case 'DRAINING':
        return 'No subagent was started: subagents are shutting down for this Session.'
      case 'UNAUTHORIZED':
        return 'No subagent was started: the Session that dispatched this command no longer owns its agent.'
      case 'UNSUPPORTED_CAPABILITY':
        return request.preset === undefined
          ? 'No subagent was started: backend "' + error.message + '".'
          : 'No subagent was started: this backend cannot apply a preset. (' + error.message + ')'
      default:
        return 'No subagent was started: ' + error.message
    }
  }
  return 'No subagent was started: ' + (error instanceof Error ? error.message : String(error))
}
