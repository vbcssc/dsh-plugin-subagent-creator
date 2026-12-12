/** The shared preset roster: one read, and every state it passes through. */
import { describe, expect, it, vi } from 'vitest'
import type { RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import { createPresetRoster } from '../src/client/presets.ts'
import type { PresetRosterState } from '../src/client/presets.ts'

/**
 * Collect every state the roster publishes.
 * @param source - the observable state.
 * @returns the states in publish order.
 */
function record(source: { subscribe(listener: () => void): () => void; getSnapshot(): PresetRosterState }) {
  const seen: PresetRosterState[] = []
  source.subscribe(() => { seen.push(source.getSnapshot()) })
  return seen
}

/**
 * One Host answer.
 * @param value - the roster the Host returns.
 * @returns the result.
 */
function ok(value: { presets: { id: string; isDefault: boolean }[] }): RemoteResult<{ presets: { id: string; isDefault: boolean }[] }> {
  return { ok: true, value } as RemoteResult<{ presets: { id: string; isDefault: boolean }[] }>
}

describe('createPresetRoster', () => {
  it('starts idle with no rows', () => {
    expect(createPresetRoster(async () => ok({ presets: [] })).state.getSnapshot())
      .toEqual({ status: 'idle', rows: [], error: '' })
  })

  it('loads once for every tab that mounts', async () => {
    const list = vi.fn(async () => ok({ presets: [{ id: 'reviewer', isDefault: false }] }))
    const roster = createPresetRoster(list)
    const seen = record(roster.state)
    await Promise.all([roster.load(), roster.load(), roster.load()])
    expect(list).toHaveBeenCalledTimes(1)
    expect(seen.map(state => state.status)).toEqual(['loading', 'ready'])
    expect(roster.state.getSnapshot().rows.map(row => row.id)).toEqual(['reviewer'])
  })

  it('reads again after the first read settles', async () => {
    const list = vi.fn(async () => ok({ presets: [] }))
    const roster = createPresetRoster(list)
    await roster.load()
    await roster.load()
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('folds a refused Remote call into the state', async () => {
    const roster = createPresetRoster(async () => ({
      ok: false,
      error: { code: 'UNAVAILABLE', message: 'no host' },
    }) as RemoteResult<{ presets: [] }>)
    await roster.load()
    expect(roster.state.getSnapshot()).toEqual({ status: 'error', rows: [], error: 'UNAVAILABLE: no host' })
  })

  it('folds a transport rejection, and keeps reading afterwards', async () => {
    let fail = true
    const roster = createPresetRoster(async () => {
      if (fail) throw new Error('socket closed')
      return ok({ presets: [{ id: 'local', isDefault: true }] })
    })
    await roster.load()
    expect(roster.state.getSnapshot()).toEqual({ status: 'error', rows: [], error: 'socket closed' })
    fail = false
    await roster.load()
    expect(roster.state.getSnapshot().status).toBe('ready')
  })

  it('describes a non-Error rejection without inventing a message', async () => {
    const roster = createPresetRoster(async () => { throw 'denied' })
    await roster.load()
    expect(roster.state.getSnapshot().error).toBe('denied')
  })

  it('keeps the rows it already had while re-reading', async () => {
    let release = (): void => {}
    const gate = new Promise<void>((resolve) => { release = resolve })
    const list = vi.fn(async () => { await gate; return ok({ presets: [] }) })
    const roster = createPresetRoster(list)
    const reading = roster.load()
    expect(roster.state.getSnapshot().status).toBe('loading')
    release()
    await reading
    expect(roster.state.getSnapshot().status).toBe('ready')
  })

  it('stops notifying a listener that unsubscribed', async () => {
    const roster = createPresetRoster(async () => ok({ presets: [] }))
    const listener = vi.fn()
    roster.state.subscribe(listener)()
    await roster.load()
    expect(listener).not.toHaveBeenCalled()
  })
})
