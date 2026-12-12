/**
 * The chosen backend against the harness's real providers, not hand-built stubs.
 *
 * `spawn` and `fork` are the two stock backends, and the whole point of the
 * inherit switch is which one a start lands on. Reading their capability flags
 * off the source (rather than restating them here) is what would have caught a
 * change in either provider — for example, a fork that learns to compose a
 * preset, or a spawn that starts seeding a child.
 */
import { describe, expect, it } from 'vitest'
import type { SubagentProvider } from '@deepseek-ai/dsh-subagent'
import { apply as applySpawn } from '../../deepseek-harness/packages/subagent/subagent-spawn-in-process/src/index.ts'
import { apply as applyFork } from '../../deepseek-harness/packages/subagent/subagent-fork-in-process/src/index.ts'
import { resolveProvider } from '../src/provider.ts'

/**
 * Register both stock backends exactly as the base bundle does.
 * @returns the roster the resolution reads.
 */
function stockRoster() {
  const registry = new Map<string, SubagentProvider>()
  const ctx = {
    subagents: {
      registerProvider(provider: SubagentProvider): void { registry.set(provider.name, provider) },
    },
  } as never
  applySpawn(ctx, { providerName: 'spawn' })
  applyFork(ctx, { providerName: 'fork' })
  return { getProvider: (name: string) => registry.get(name) }
}

describe('the stock backends', () => {
  it('starts a fresh child on spawn', () => {
    expect(resolveProvider(stockRoster(), { inheritContext: false }))
      .toEqual({ kind: 'provider', name: 'spawn' })
  })

  it('starts an inheriting child on fork', () => {
    expect(resolveProvider(stockRoster(), { inheritContext: true }))
      .toEqual({ kind: 'provider', name: 'fork' })
  })

  it('refuses a configured spawn for an inheriting child', () => {
    const choice = resolveProvider(stockRoster(), { configured: 'spawn', inheritContext: true })
    expect(choice.kind).toBe('error')
    expect(choice.kind === 'error' && choice.text).toContain('inherits this conversation')
  })

  it('refuses a configured fork for a fresh child', () => {
    const choice = resolveProvider(stockRoster(), { configured: 'fork', inheritContext: false })
    expect(choice.kind).toBe('error')
    expect(choice.kind === 'error' && choice.text).toContain('preset-capable')
  })
})
