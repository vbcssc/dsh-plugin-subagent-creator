/**
 * The page's preset roster, read once and shared by every open creator tab.
 *
 * Reading it is a Remote call, so the roster is a store rather than component
 * state: several tabs of this page are addressable at once, and a tab that
 * mounts second should show what the first already read instead of asking the
 * Host again.
 */
import type { RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import type { AgentPresetRoster, AgentPresetRow } from '@deepseek-ai/dsh-agent-preset-registry/types'

/** What the page knows about the roster at one moment. */
export interface PresetRosterState {
  /** `idle` before the first read; `ready` covers both a list and an empty deployment. */
  readonly status: 'idle' | 'loading' | 'ready' | 'error'
  /** Rows the Host last reported, including the ones it cannot compose. */
  readonly rows: readonly AgentPresetRow[]
  /** Failure text while `status` is `error`, empty otherwise. */
  readonly error: string
}

/** The roster store plus the read that refreshes it. */
export interface PresetRoster {
  /** Observable state; the slot renderer binds it as `usePresets`. */
  readonly state: {
    getSnapshot(): PresetRosterState
    subscribe(listener: () => void): () => void
  }
  /**
   * Read the roster, unless a read is already running.
   * @returns when the read settles; a failure lands in the state, not in a throw.
   */
  load(): Promise<void>
}

/** State before any read, and after a read nothing has replaced. */
const INITIAL: PresetRosterState = { status: 'idle', rows: [], error: '' }

/**
 * Create the roster store.
 * @param list - the Remote read to perform; injected so a spec needs no Host.
 * @returns the store and its read.
 */
export function createPresetRoster(list: () => Promise<RemoteResult<AgentPresetRoster>>): PresetRoster {
  let state = INITIAL
  const listeners = new Set<() => void>()
  let inflight: Promise<void> | undefined

  const publish = (next: PresetRosterState): void => {
    state = next
    for (const listener of listeners) listener()
  }

  const read = async (): Promise<void> => {
    publish({ status: 'loading', rows: state.rows, error: '' })
    let result: RemoteResult<AgentPresetRoster>
    try {
      result = await list()
    } catch (error: unknown) {
      publish({ status: 'error', rows: [], error: error instanceof Error ? error.message : String(error) })
      return
    }
    if (!result.ok) {
      publish({ status: 'error', rows: [], error: result.error.code + ': ' + result.error.message })
      return
    }
    publish({ status: 'ready', rows: result.value.presets, error: '' })
  }

  return {
    state: {
      getSnapshot: () => state,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    load: () => {
      inflight ??= read().finally(() => { inflight = undefined })
      return inflight
    },
  }
}
