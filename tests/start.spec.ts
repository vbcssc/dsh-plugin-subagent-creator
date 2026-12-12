/** Starting one child: what is asked of the service, and how a refusal reads. */
import { describe, expect, it, vi } from 'vitest'
import { SubagentError } from '@deepseek-ai/dsh-subagent'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { startSubagent } from '../src/start.ts'
import type { SubagentStarter } from '../src/start.ts'
import type { AgentLineRequest } from '../src/agent-line.ts'

const PARENT = { id: 'parent' } as unknown as Agent

/**
 * A subagent service double: the activation resolves with a fixed child id, or
 * rejects with what the spec passes.
 * @param settle - the activation outcome.
 * @returns the slice the Host half uses, plus the activation spy.
 */
function service(settle: { readonly childId: string } | { readonly error: unknown }) {
  const startActivation = vi.fn(async () => {
    if ('error' in settle) throw settle.error
    return {
      childId: settle.childId,
      result: Promise.resolve({ status: 'completed' } as never),
      dispose: () => {},
    }
  })
  const starter = { startActivation } as unknown as SubagentStarter
  return { starter, startActivation }
}

const SIGNAL = new AbortController().signal

describe('startSubagent', () => {
  it('asks for one activation on the chosen backend, delivered to the parent', async () => {
    const { starter, startActivation } = service({ childId: 'child-1' })
    const request: AgentLineRequest = { task: 'Read the diff.', label: 'Diff review', preset: 'reviewer' }
    const result = await startSubagent({ subagents: starter, parent: PARENT, signal: SIGNAL, provider: 'spawn' }, request)
    expect(result).toEqual({ kind: 'success', text: 'Started subagent "Diff review" on preset "reviewer" (spawn, child-1).' })
    expect(startActivation).toHaveBeenCalledTimes(1)
    const spec = startActivation.mock.calls[0]![0] as Record<string, unknown>
    expect(spec['provider']).toBe('spawn')
    expect(spec['label']).toBe('Diff review')
    expect(spec['delivery']).toBe('parent')
    expect(spec['signal']).toBe(SIGNAL)
    expect(spec['parent']).toBe(PARENT)
    expect(spec['prompt']).toEqual([{ type: 'text', text: 'Read the diff.' }])
    expect(spec['agentPreset']).toBe('reviewer')
  })

  it('omits the preset so the child joins the parent composition', async () => {
    const { starter, startActivation } = service({ childId: 'child-2' })
    const result = await startSubagent(
      { subagents: starter, parent: PARENT, signal: SIGNAL, provider: 'spawn' },
      { task: 'Read the diff.', label: 'Diff review' },
    )
    expect(result).toEqual({ kind: 'success', text: 'Started subagent "Diff review" (spawn, child-2).' })
    const spec = startActivation.mock.calls[0]![0] as Record<string, unknown>
    expect(spec['parent']).toBe(PARENT)
    expect(spec['prompt']).toEqual([{ type: 'text', text: 'Read the diff.' }])
    expect(spec).not.toHaveProperty('agentPreset')
  })

  it('reports an inheriting child on the seeding backend', async () => {
    const { starter, startActivation } = service({ childId: 'child-3' })
    const result = await startSubagent(
      { subagents: starter, parent: PARENT, signal: SIGNAL, provider: 'fork' },
      { task: 'Continue the work.', label: 'Next step', inheritContext: true },
    )
    expect(result).toEqual({
      kind: 'success',
      text: 'Started subagent "Next step" (fork, inheriting this conversation, child-3).',
    })
    expect((startActivation.mock.calls[0]![0] as Record<string, unknown>)['prompt'])
      .toEqual([{ type: 'text', text: 'Continue the work.' }])
  })

  it('turns a capacity refusal into an actionable line', async () => {
    const { starter } = service({ error: new SubagentError('limit', 'ACTIVATION_LIMIT_REACHED') })
    expect(await startSubagent(
      { subagents: starter, parent: PARENT, signal: SIGNAL, provider: 'spawn' },
      { task: 'Read the diff.', label: 'Diff review' },
    )).toEqual({
      kind: 'error',
      text: 'No subagent was started: the active-subagent limit is reached. Stop or finish one first.',
    })
  })

  it('names the backend when a preset was asked for and cannot be applied', async () => {
    const { starter } = service({ error: new SubagentError('bare provider', 'UNSUPPORTED_CAPABILITY') })
    const withPreset = await startSubagent(
      { subagents: starter, parent: PARENT, signal: SIGNAL, provider: 'fork' },
      { task: 'Read the diff.', label: 'Diff review', preset: 'reviewer' },
    )
    expect(withPreset).toEqual({
      kind: 'error',
      text: 'No subagent was started: this backend cannot apply a preset. (bare provider)',
    })
    const withoutPreset = await startSubagent(
      { subagents: starter, parent: PARENT, signal: SIGNAL, provider: 'fork' },
      { task: 'Read the diff.', label: 'Diff review' },
    )
    expect(withoutPreset).toEqual({ kind: 'error', text: 'No subagent was started: backend "bare provider".' })
  })

  it('reports an unauthorized parent and a draining service verbatim enough to act on', async () => {
    const unauthorized = service({ error: new SubagentError('stale', 'UNAUTHORIZED') })
    expect((await startSubagent(
      { subagents: unauthorized.starter, parent: PARENT, signal: SIGNAL, provider: 'spawn' },
      { task: 'Read the diff.', label: 'Diff review' },
    )).kind).toBe('error')
    const draining = service({ error: new SubagentError('shutting down', 'DRAINING') })
    expect(await startSubagent(
      { subagents: draining.starter, parent: PARENT, signal: SIGNAL, provider: 'spawn' },
      { task: 'Read the diff.', label: 'Diff review' },
    )).toEqual({
      kind: 'error',
      text: 'No subagent was started: subagents are shutting down for this Session.',
    })
  })

  it('passes an unclassified failure through with its own message', async () => {
    const { starter } = service({ error: new Error('provider exploded') })
    expect(await startSubagent(
      { subagents: starter, parent: PARENT, signal: SIGNAL, provider: 'spawn' },
      { task: 'Read the diff.', label: 'Diff review' },
    )).toEqual({ kind: 'error', text: 'No subagent was started: provider exploded' })
  })

  it('describes a non-Error rejection without inventing a message', async () => {
    const { starter } = service({ error: 'plain string' })
    expect(await startSubagent(
      { subagents: starter, parent: PARENT, signal: SIGNAL, provider: 'spawn' },
      { task: 'Read the diff.', label: 'Diff review' },
    )).toEqual({ kind: 'error', text: 'No subagent was started: plain string' })
  })
})
