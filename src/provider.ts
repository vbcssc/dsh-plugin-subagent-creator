/**
 * Choose the backend one created child runs on.
 *
 * A deployment decides this, not the page: the subagent registry accepts any
 * number of providers, and only some of them can do what a created child needs
 * — compose with its own preset and stay continuable afterwards, or seed the
 * child with this conversation and stay continuable. Resolution is therefore an
 * explicit step with a stated outcome, never a fallback buried in the start
 * call: a configured name that is not registered, or a deployment with nothing
 * suitable, is a refusal naming what `/agent` needs.
 *
 * Whether a child inherits this conversation is a property of the backend, not
 * a per-start flag: the service rejects a preset on a provider that inherits
 * parent context. So the choice is between two backends, and each request picks
 * the one whose contract matches what it asked for.
 */
import type { SubagentProvider } from '@deepseek-ai/dsh-subagent'
import type { SubagentStarter } from './start.ts'

/**
 * The registry reads this module performs.
 *
 * Lookup by name only: the runtime keeps its provider map private and exposes
 * no enumeration, so a name this module did not think to ask for simply cannot
 * be discovered. Resolution therefore names the backends it knows instead of
 * scanning whatever the deployment happens to register.
 */
export type ProviderRoster = Pick<SubagentStarter, 'getProvider'>

/** What the caller asks the backend to do. */
export interface ProviderNeed {
  /** Deployment-configured provider name; when set, it must satisfy the request. */
  readonly configured?: string
  /** Whether the child must be seeded with this conversation's completed turns. */
  readonly inheritContext: boolean
}

/** Outcome of resolving the backend. */
export type ProviderChoice =
  | { readonly kind: 'provider'; readonly name: string }
  | { readonly kind: 'error'; readonly text: string }

/** Providers that seed a child with this conversation, preferred first. */
const INHERITING = ['fork'] as const

/** Providers that start a child fresh, preferred first. */
const FRESH = ['spawn'] as const

/**
 * Whether one provider can run a created child: compose on its own terms and
 * accept later messages.
 * @param provider - the registered provider.
 * @param inheritContext - whether the child must see this conversation's completed turns.
 * @returns whether it satisfies both requirements.
 */
function suitable(provider: SubagentProvider, inheritContext: boolean): boolean {
  if (provider.prepareContinuable === undefined) return false
  return inheritContext ? provider.inheritsParentContext : !provider.inheritsParentContext
}

/**
 * Whether one provider can serve a request: fresh children also need an
 * independent preset, while an inheriting child takes its parent's composition.
 * @param provider - the registered provider.
 * @param inheritContext - whether the child must see this conversation.
 * @returns whether the provider serves the request.
 */
function serves(provider: SubagentProvider, inheritContext: boolean): boolean {
  if (!suitable(provider, inheritContext)) return false
  return inheritContext || provider.capabilities.agentPreset
}

/**
 * The preferred provider names for one need, most suitable first.
 * @param inheritContext - whether the child must see this conversation.
 * @returns the names to try before falling back to any suitable provider.
 */
function preferred(inheritContext: boolean): readonly string[] {
  return inheritContext ? INHERITING : FRESH
}

/**
 * What `/agent` needs from a backend, for a refusal that names the gap.
 * @param inheritContext - whether the child must see this conversation.
 * @returns the requirement clause.
 */
function requirement(inheritContext: boolean): string {
  return inheritContext
    ? 'a provider that inherits this conversation and stays continuable'
    : 'a preset-capable provider that stays continuable'
}

/**
 * Resolve the backend for one start.
 * @param roster - the subagent registry.
 * @param need - the configured name and whether the child inherits this conversation.
 * @returns the provider to start on, or the reason none can be used.
 */
export function resolveProvider(roster: ProviderRoster, need: ProviderNeed): ProviderChoice {
  const { configured, inheritContext } = need
  if (configured !== undefined) {
    const provider = roster.getProvider(configured)
    if (provider === undefined) {
      return {
        kind: 'error',
        text: 'no subagent provider named "' + configured + '" is registered in this deployment;'
          + ' /agent needs ' + requirement(inheritContext),
      }
    }    if (!serves(provider, inheritContext)) {
      return {
        kind: 'error',
        text: 'subagent provider "' + configured + '" cannot start a created child: '
          + '/agent needs ' + requirement(inheritContext),
      }
    }
    return { kind: 'provider', name: provider.name }
  }
  for (const name of preferred(inheritContext)) {
    const provider = roster.getProvider(name)
    if (provider !== undefined && serves(provider, inheritContext)) return { kind: 'provider', name }
  }
  return {
    kind: 'error',
    text: 'this deployment registers no ' + preferred(inheritContext).map(name => '"' + name + '"').join(' or ')
      + ' that can start a created child; /agent needs ' + requirement(inheritContext),
  }
}
