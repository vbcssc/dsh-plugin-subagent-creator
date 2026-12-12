/**
 * The Host half: the `/agent` registration, and what one invocation does.
 *
 * The command and subagent registries are recorders here. What matters is the
 * definition handed to the registry (name, hint, and that the task text stays
 * out of the session log) and the one activation a dispatch performs, plus the
 * fact that a deployment without a command registry still mounts.
 */
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { CommandDefinition, CommandInvocation, CommandResult } from '@deepseek-ai/dsh-commands'
import { apply, inject } from '../src/index.ts'
import { parseAgentLine } from '../src/agent-line.ts'

const PARENT = { id: 'parent' } as unknown as Agent

/** One provider as the registry hands it to resolution. */
function provider(name: string, options: { preset?: boolean; continuable?: boolean; inherits?: boolean } = {}) {
  return {
    name,
    capabilities: { agentPreset: options.preset ?? true },
    inheritsParentContext: options.inherits ?? false,
    ...(options.continuable ?? true) ? { prepareContinuable: () => { throw new Error('unused') } } : {},
  }
}

/**
 * Boot the Host half over recorded registries.
 * @param providers - providers the fake registry lists.
 * @param options - `commands: false` boots a deployment with no command registry.
 * @returns the recorded definitions and the activation spy.
 */
async function boot(
  providers: readonly unknown[] = [provider('spawn'), provider('fork', { preset: false, inherits: true })],
  options: { commands?: boolean } = {},
) {
  const ctx = new Context()
  const definitions: CommandDefinition[] = []
  const startActivation = vi.fn(async () => ({
    childId: 'child-1',
    result: Promise.resolve({ status: 'completed' } as never),
    dispose: () => {},
  }))
  const byName = new Map(providers.map(entry => [(entry as { name: string }).name, entry]))
  const subagents = {
    startActivation,
    getProvider: (name: string) => byName.get(name),
  }
  const commands = {
    register: vi.fn((definition: CommandDefinition) => {
      definitions.push(definition)
      return () => { definitions.splice(definitions.indexOf(definition), 1) }
    }),
  }
  ctx.provide('subagents', subagents as never)
  if (options.commands !== false) ctx.provide('commands', commands as never)
  const fiber = ctx.plugin({ inject: [...inject], apply })
  await fiber.await()
  return { ctx, fiber, definitions, commands, startActivation }
}

/**
 * Dispatch one line through the registered definition.
 * @param definition - the registered command.
 * @param rawInput - text following the command name.
 * @returns the handler's result.
 */
function dispatch(definition: CommandDefinition, rawInput: string): Promise<CommandResult> {
  const invocation: CommandInvocation = {
    commandId: 'c-1' as CommandInvocation['commandId'],
    agent: PARENT,
    rawInput,
    attachments: [],
    signal: new AbortController().signal,
  }
  return Promise.resolve(definition.handler(invocation))
}

describe('subagent creator host half', () => {
  it('registers one /agent command and keeps the task out of the session log', async () => {
    const h = await boot()
    try {
      expect(h.definitions).toHaveLength(1)
      const [definition] = h.definitions
      expect(definition!.name).toBe('agent')
      expect(definition!.definitionId).toBe('dsh-plugin-subagent-creator')
      expect(definition!.recordInput).toBe(false)
      expect(definition!.input?.hint).toBe('[--preset <id>] [--label <name>] [--inherit-context] <task>')
      expect(definition!.description).toContain('--preset')
      expect(definition!.description).toContain('--inherit-context')
    } finally { await h.fiber.dispose() }
  })

  it('starts one child on the preferred backend', async () => {
    const h = await boot()
    try {
      const result = await dispatch(h.definitions[0]!, '--preset reviewer\n--label Diff review\nRead the diff.')
      expect(result).toEqual({
        kind: 'success',
        text: 'Started subagent "Diff review" on preset "reviewer" (spawn, child-1).',
      })
      expect(h.startActivation).toHaveBeenCalledTimes(1)
      const spec = h.startActivation.mock.calls[0]![0] as Record<string, unknown>
      expect(spec['provider']).toBe('spawn')
      expect(spec['delivery']).toBe('parent')
      expect(spec['parent']).toBe(PARENT)
      expect(spec['prompt']).toEqual([{ type: 'text', text: 'Read the diff.' }])
      expect(spec['agentPreset']).toBe('reviewer')
    } finally { await h.fiber.dispose() }
  })

  it('refuses a malformed line with the usage the composer also shows', async () => {
    const h = await boot()
    try {
      const result = await dispatch(h.definitions[0]!, '   ')
      expect(result).toEqual({
        kind: 'error',
        text: 'Usage: /agent [--preset <id>] [--label <name>] [--inherit-context] <task>\n'
          + 'no task: write the instruction after the options',
      })
      expect(h.startActivation).not.toHaveBeenCalled()
    } finally { await h.fiber.dispose() }
  })

  it('starts an inheriting child on the seeding backend', async () => {
    const h = await boot()
    try {
      const result = await dispatch(h.definitions[0]!, '--label Next step\n--inherit-context\nContinue the work.')
      expect(result).toEqual({
        kind: 'success',
        text: 'Started subagent "Next step" (fork, inheriting this conversation, child-1).',
      })
      const spec = h.startActivation.mock.calls[0]![0] as Record<string, unknown>
      expect(spec['provider']).toBe('fork')
      expect(spec['prompt']).toEqual([{ type: 'text', text: 'Continue the work.' }])
      expect(spec['agentPreset']).toBeUndefined()
    } finally { await h.fiber.dispose() }
  })

  it('refuses --inherit-context with --preset before activating', async () => {
    const h = await boot()
    try {
      const result = await dispatch(h.definitions[0]!, '--preset reviewer\n--inherit-context\nRead the diff.')
      expect(result.kind).toBe('error')
      expect(result.kind === 'error' && result.text).toContain('cannot be combined with --preset')
      expect(h.startActivation).not.toHaveBeenCalled()
    } finally { await h.fiber.dispose() }
  })

  it('refuses before activating when the deployment has no seeding backend', async () => {
    const h = await boot([provider('spawn')])
    try {
      const result = await dispatch(h.definitions[0]!, '--inherit-context\nContinue the work.')
      expect(result.kind).toBe('error')
      expect(result.kind === 'error' && result.text).toContain('inherits this conversation')
      expect(h.startActivation).not.toHaveBeenCalled()
    } finally { await h.fiber.dispose() }
  })

  it('refuses before activating when no registered provider can start a created child', async () => {
    const h = await boot([provider('fork', { preset: false })])
    try {
      const result = await dispatch(h.definitions[0]!, 'Read the diff.')
      expect(result.kind).toBe('error')
      expect(result.kind === 'error' && result.text).toContain('this deployment registers no "spawn"')
      expect(h.startActivation).not.toHaveBeenCalled()
    } finally { await h.fiber.dispose() }
  })

  it('takes the registration back when the plugin is disposed', async () => {
    const h = await boot()
    expect(h.definitions).toHaveLength(1)
    await h.fiber.dispose()
    expect(h.definitions).toEqual([])
  })

  it('stays mounted in a deployment with no command registry', async () => {
    const h = await boot([provider('spawn')], { commands: false })
    try {
      expect(h.definitions).toEqual([])
    } finally { await h.fiber.dispose() }
  })
})

describe('the composed line', () => {
  it('is readable by the grammar it targets', () => {
    expect(parseAgentLine('\n--preset reviewer\n--label Diff review\n--\nRead the diff.\n').kind).toBe('request')
  })
})
