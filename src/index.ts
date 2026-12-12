/**
 * Host half: the `/agent` command that starts one child Agent for the Session
 * that dispatched it.
 *
 * A client plugin cannot create a subagent by itself: the subagent Remote
 * surface deliberately exposes only prompt and interrupt, while creation is a
 * Host seam that requires the exact live parent Agent. A registered command is
 * the sanctioned crossing — the composer and this plugin's page both reach the
 * same handler, and the child is started by the same code path either way.
 *
 * The grammar, the backend choice, and the activation live in their own modules
 * so each is testable without a Context; this file only wires them.
 */
import type { Context } from '@deepseek-ai/cordis'
import { CommandDefinitionId } from '@deepseek-ai/dsh-commands/brand'
import type { CommandInvocation, CommandResult } from '@deepseek-ai/dsh-commands'
import type {} from '@deepseek-ai/dsh-subagent'
import { parseAgentLine } from './agent-line.ts'
import { resolveProvider } from './provider.ts'
import { startSubagent } from './start.ts'

export const name = 'subagent-creator'

/** The subagent registry is what this plugin is for; without it there is nothing to wire. */
export const inject = ['subagents']

/** Deployment choices for the command. */
export interface Config {
  /**
   * Registered subagent provider to start children on. Omitted, the plugin
   * takes `spawn` when it is usable and otherwise the first provider that can
   * apply a preset and stay continuable.
   */
  readonly provider?: string
}

/** Standard-schema validator for {@link Config}; the Loader rejects a bad row before apply. */
export const Config: { '~standard': { readonly version: 1; readonly vendor: string; readonly validate: (value: unknown) => { readonly value: Config } | { readonly issues: readonly { readonly message: string }[] } } } = {
  '~standard': {
    version: 1,
    vendor: 'dsh-plugin-subagent-creator',
    validate: (value: unknown) => {
      if (value === undefined || value === null) return { value: {} }
      if (typeof value !== 'object') return { issues: [{ message: 'config must be an object' }] }
      const provider = (value as { provider?: unknown }).provider
      if (provider === undefined) return { value: {} }
      if (typeof provider !== 'string' || provider.trim() === '') {
        return { issues: [{ message: 'provider must be a non-empty string' }] }
      }
      return { value: { provider: provider.trim() } }
    },
  },
}

/** Summary shown wherever the command is listed. */
const DESCRIPTION =
  'Start a subagent with its own preset and task, or one that inherits this conversation. '
  + 'Options are one per line: --preset <id>, --label <name>, --inherit-context, then the task.'

/** Placeholder a capable composer shows before the user types the options. */
const HINT = '[--preset <id>] [--label <name>] [--inherit-context] <task>'

/**
 * Host plugin body: register `/agent` when this deployment has a command
 * registry, and stay mounted when it does not.
 * @param ctx - Host root context carrying the subagent registry.
 * @param config - validated deployment choices.
 */
export function apply(ctx: Context, config: Config = {}): void {
  const configured = config.provider
  ctx.inject(['commands'], (scope) => {
    scope.effect(
      () => scope.commands.register({
        definitionId: CommandDefinitionId('dsh-plugin-subagent-creator'),
        name: 'agent',
        description: DESCRIPTION,
        input: { hint: HINT },
        // The started child's descriptor is the durable record of what was
        // asked for; repeating the whole task in this Session's log as well
        // would store the prompt twice.
        recordInput: false,
        handler: async (invocation: CommandInvocation): Promise<CommandResult> => {
          const parsed = parseAgentLine(invocation.rawInput)
          if (parsed.kind === 'error') {
            return { kind: 'error', text: 'Usage: /agent ' + HINT + '\n' + parsed.error }
          }
          const choice = resolveProvider(ctx.subagents, {
            ...configured === undefined ? {} : { configured },
            inheritContext: parsed.request.inheritContext === true,
          })
          if (choice.kind === 'error') return { kind: 'error', text: choice.text }
          return startSubagent({
            subagents: ctx.subagents,
            parent: invocation.agent,
            signal: invocation.signal,
            provider: choice.name,
          }, parsed.request)
        },
      }),
      'subagent-creator: /agent command',
    )
  })
}
