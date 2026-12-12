/** Choosing the backend for a created child. */
import { describe, expect, it } from 'vitest'
import type { SubagentProvider } from '@deepseek-ai/dsh-subagent'
import { resolveProvider } from '../src/provider.ts'
import type { ProviderRoster } from '../src/provider.ts'

/**
 * A provider that is preset-capable, fresh-context, and continuable, as `spawn` is.
 * @param name - registered name.
 * @returns the provider.
 */
function capable(name: string): SubagentProvider {
  return {
    name,
    capabilities: { agentPreset: true },
    inheritsParentContext: false,
    prepareContinuable: () => { throw new Error('unused') },
  } as unknown as SubagentProvider
}

/**
 * A provider that seeds the child with the parent conversation, as `fork` is.
 * @param name - registered name.
 * @returns the provider.
 */
function seeding(name: string): SubagentProvider {
  return {
    name,
    capabilities: { agentPreset: false },
    inheritsParentContext: true,
    prepareContinuable: () => { throw new Error('unused') },
  } as unknown as SubagentProvider
}

/**
 * A provider that can do neither: no preset and no inherited context.
 * @param name - registered name.
 * @returns the provider.
 */
function bare(name: string): SubagentProvider {
  return {
    name,
    capabilities: { agentPreset: false },
    inheritsParentContext: false,
  } as unknown as SubagentProvider
}

/**
 * A roster over a fixed set of providers.
 * @param providers - providers to register.
 * @returns the roster slice resolution reads.
 */
function roster(providers: readonly SubagentProvider[]): ProviderRoster {
  const byName = new Map(providers.map(provider => [provider.name, provider]))
  return { getProvider: name => byName.get(name) }
}

describe('resolveProvider', () => {
  describe('a fresh child', () => {
    it('takes spawn when the deployment names none', () => {
      expect(resolveProvider(roster([seeding('fork'), capable('spawn')]), { inheritContext: false }))
        .toEqual({ kind: 'provider', name: 'spawn' })
    })

    it('does not scan for a differently named stand-in when spawn is absent', () => {
      expect(resolveProvider(roster([seeding('fork'), capable('local')]), { inheritContext: false }))
        .toEqual({
          kind: 'error',
          text: 'this deployment registers no "spawn" that can start a created child; '
            + '/agent needs a preset-capable provider that stays continuable',
        })
    })

    it('refuses when spawn exists but cannot apply a preset', () => {
      expect(resolveProvider(roster([bare('spawn'), capable('local')]), { inheritContext: false }))
        .toEqual({
          kind: 'error',
          text: 'this deployment registers no "spawn" that can start a created child; '
            + '/agent needs a preset-capable provider that stays continuable',
        })
    })

    it('never picks a seeding provider for a fresh child', () => {
      expect(resolveProvider(roster([seeding('fork')]), { inheritContext: false })).toEqual({
        kind: 'error',
        text: 'this deployment registers no "spawn" that can start a created child; '
          + '/agent needs a preset-capable provider that stays continuable',
      })
    })

    it('honours a configured name that is usable', () => {
      expect(resolveProvider(roster([capable('spawn'), capable('local')]), { configured: 'local', inheritContext: false }))
        .toEqual({ kind: 'provider', name: 'local' })
    })

    it('refuses a configured name that is absent', () => {
      expect(resolveProvider(roster([capable('spawn'), capable('local')]), { configured: 'missing', inheritContext: false }))
        .toEqual({
          kind: 'error',
          text: 'no subagent provider named "missing" is registered in this deployment; '
            + '/agent needs a preset-capable provider that stays continuable',
        })
    })

    it('refuses a configured name on an empty deployment', () => {
      expect(resolveProvider(roster([]), { configured: 'missing', inheritContext: false })).toEqual({
        kind: 'error',
        text: 'no subagent provider named "missing" is registered in this deployment; '
          + '/agent needs a preset-capable provider that stays continuable',
      })
    })

    it('refuses a configured provider that cannot start a created child', () => {
      expect(resolveProvider(roster([bare('fork')]), { configured: 'fork', inheritContext: false })).toEqual({
        kind: 'error',
        text: 'subagent provider "fork" cannot start a created child: '
          + '/agent needs a preset-capable provider that stays continuable',
      })
    })

    it('refuses a provider that applies presets but cannot stay continuable', () => {
      const oneShot = { name: 'once', capabilities: { agentPreset: true }, inheritsParentContext: false } as unknown as SubagentProvider
      expect(resolveProvider(roster([oneShot]), { inheritContext: false }).kind).toBe('error')
    })

    it('explains an empty deployment without a configured name', () => {
      expect(resolveProvider(roster([]), { inheritContext: false })).toEqual({
        kind: 'error',
        text: 'this deployment registers no "spawn" that can start a created child; '
          + '/agent needs a preset-capable provider that stays continuable',
      })
    })
  })

  describe('a child that inherits this conversation', () => {
    it('takes fork when the deployment names none', () => {
      expect(resolveProvider(roster([capable('spawn'), seeding('fork')]), { inheritContext: true }))
        .toEqual({ kind: 'provider', name: 'fork' })
    })

    it('never picks spawn, which starts fresh', () => {
      expect(resolveProvider(roster([capable('spawn')]), { inheritContext: true })).toEqual({
        kind: 'error',
        text: 'this deployment registers no "fork" that can start a created child; '
          + '/agent needs a provider that inherits this conversation and stays continuable',
      })
    })

    it('does not accept a seeding provider registered under another name', () => {
      expect(resolveProvider(roster([capable('spawn'), seeding('seed')]), { inheritContext: true }))
        .toEqual({
          kind: 'error',
          text: 'this deployment registers no "fork" that can start a created child; '
            + '/agent needs a provider that inherits this conversation and stays continuable',
        })
    })

    it('honours a configured seeding provider under its own name', () => {
      expect(resolveProvider(roster([capable('spawn'), seeding('seed')]), { configured: 'seed', inheritContext: true }))
        .toEqual({ kind: 'provider', name: 'seed' })
    })

    it('refuses a configured spawn for an inheriting child, naming the requirement', () => {
      expect(resolveProvider(roster([capable('spawn'), seeding('fork')]), { configured: 'spawn', inheritContext: true }))
        .toEqual({
          kind: 'error',
          text: 'subagent provider "spawn" cannot start a created child: '
            + '/agent needs a provider that inherits this conversation and stays continuable',
        })
    })

    it('says so when no registered provider seeds a child', () => {
      expect(resolveProvider(roster([capable('spawn'), capable('local')]), { inheritContext: true }).kind).toBe('error')
    })

    it('refuses a seeding provider that cannot stay continuable', () => {
      const oneShot = { name: 'seed-once', capabilities: { agentPreset: false }, inheritsParentContext: true } as unknown as SubagentProvider
      expect(resolveProvider(roster([oneShot]), { inheritContext: true }).kind).toBe('error')
    })
  })
})
