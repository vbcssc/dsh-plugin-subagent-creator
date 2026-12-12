// @vitest-environment jsdom
/**
 * The plugin's client registrations, and their removal when the plugin goes.
 *
 * The registries are recorders: what matters is what was handed to them — the
 * tab type, the page under the type's id, the header entry at its order, and
 * the injected face each of them receives — plus the fact that every
 * registration is taken back after dispose, which is what makes a reload safe.
 */
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import type { SidebarRightTabDefinition } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { SUBAGENT_CREATOR_ID, SUBAGENT_CREATOR_KIND } from '../src/client/definition.tsx'
import { apply, inject } from '../src/client/index.ts'
import { SubagentCreatorAction } from '../src/client/SubagentCreatorAction.tsx'
import type { SubagentCreatorActionInjected } from '../src/client/SubagentCreatorAction.tsx'
import { SubagentCreatorBody } from '../src/client/SubagentCreatorBody.tsx'
import type { SubagentCreatorInjected } from '../src/client/SubagentCreatorBody.tsx'

interface Recorded {
  name: string
  key?: string
  id?: string
  order?: number
  locale: string
  inject: (() => SubagentCreatorInjected & SubagentCreatorActionInjected) | undefined
  component: unknown
}

const SESSION = 'creator-session' as SessionId

/**
 * Boot the client half over recorded registries.
 * @param execute - what `commands/execute` answers.
 * @returns the recorders and the running fiber.
 */
async function boot(execute = vi.fn(async () => ({
  ok: true as const,
  value: { commandId: 'c-1', result: { kind: 'success' as const, text: 'Started subagent "x" (spawn, child-1).' } },
}))) {
  const ctx = new Context()
  const definitions: SidebarRightTabDefinition[] = []
  const tabs = {
    register: vi.fn((definition: SidebarRightTabDefinition) => {
      definitions.push(definition)
      return () => { definitions.splice(definitions.indexOf(definition), 1) }
    }),
    get: (kind: string) => definitions.find(definition => definition.kind === kind),
  }
  const registered: Recorded[] = []
  const slots = {
    inject: vi.fn((_name: string, register: () => () => void) => register()),
    register: vi.fn((options: Omit<Recorded, 'component'>, component: unknown) => {
      const entry: Recorded = { ...options, component }
      registered.push(entry)
      return () => { registered.splice(registered.indexOf(entry), 1) }
    }),
  }
  const dictionaries = new Map<string, unknown>()
  const locale = {
    bind: vi.fn(() => (key: string) => key),
    register: vi.fn((ns: string, dicts: unknown) => {
      dictionaries.set(ns, dicts)
      return () => { dictionaries.delete(ns) }
    }),
  }
  const list = vi.fn(async () => ({ ok: true as const, value: { presets: [{ id: 'reviewer', isDefault: false }] } }))
  const opened: { sessionId: string; kind: string; preferNewPane: boolean }[] = []
  const sidebarRight = {
    mounted: { getSnapshot: () => SESSION },
    openTab: vi.fn(),
    openResource: vi.fn(),
    openTabIn: vi.fn((sessionId: string, kind: string, options: { preferNewPane: boolean }) => {
      opened.push({ sessionId, kind, preferNewPane: options.preferNewPane })
    }),
    openResourceIn: vi.fn(),
  }
  const refreshProjections = vi.fn(async () => {})
  const remote = { agentPresets: { list }, commands: { execute } }
  const archivedSessionIds = { current: [] as string[] }
  const workspaces = {
    list: {
      getSnapshot: () => ({ archivedSessionIds: archivedSessionIds.current }),
      subscribe: () => () => {},
    },
    archiveSession: vi.fn(async (sessionId: string) => { archivedSessionIds.current = [sessionId] }),
    unarchiveSession: vi.fn(async () => { archivedSessionIds.current = [] }),
  }
  ctx.provide('sidebarRightTabs', tabs as never)
  ctx.provide('slots', slots as never)
  ctx.provide('locale', locale as never)
  ctx.provide('sidebarRight', sidebarRight as never)
  ctx.provide('sessions', { refreshProjections } as never)
  ctx.provide('workspaces', workspaces as never)
  ctx.provide('remote', remote as never)
  ctx.provide('remote.commands', remote.commands as never)
  ctx.provide('remote.agentPresets', remote.agentPresets as never)
  const fiber = ctx.plugin({ inject: [...inject], apply })
  await fiber.await()
  return {
    fiber, tabs, definitions, registered, dictionaries, slots, list, execute, opened,
    sidebarRight, refreshProjections, workspaces, archivedSessionIds,
  }
}

describe('subagent creator plugin', () => {
  it('registers the type, its guide card, the page, the header entry, and the stylesheet', async () => {
    const h = await boot()
    try {
      const definition = h.tabs.get(SUBAGENT_CREATOR_KIND)
      expect(definition?.id).toBe(SUBAGENT_CREATOR_ID)
      expect(definition?.priority).toBeUndefined()
      expect(definition?.guide?.map(entry => entry.order)).toEqual([50])
      expect(h.dictionaries.get('subagentCreator')).toMatchObject({ zh: expect.any(Object), en: expect.any(Object) })

      const page = h.registered.find(entry => entry.name === 'sidebar.right.pane.tab')
      expect(page?.key).toBe(SUBAGENT_CREATOR_ID)
      expect(page?.locale).toBe('subagentCreator')
      expect(page?.component).toBe(SubagentCreatorBody)

      const action = h.registered.find(entry => entry.name === 'conversation.session.header.actions')
      expect(action?.id).toBe('subagent-creator')
      // Immediately right of the preset label, before the catalog and jobs.
      expect(action?.order).toBe(0)
      expect(action?.component).toBe(SubagentCreatorAction)

      expect(document.getElementById('dsh-plugin-subagent-creator-styles')).not.toBeNull()
    } finally { await h.fiber.dispose() }
  })

  it('serves a shared roster, the dispatch, and two navigations to the page', async () => {
    const h = await boot()
    try {
      const page = h.registered.find(entry => entry.name === 'sidebar.right.pane.tab')!
      const face = page.inject!()
      expect(face.hooks.presets.getSnapshot()).toEqual({ status: 'idle', rows: [], error: '' })
      await face.loadPresets()
      expect(h.list).toHaveBeenCalledTimes(1)
      expect(face.hooks.presets.getSnapshot().rows.map(row => row.id)).toEqual(['reviewer'])

      expect(await face.create(SESSION, { task: 'Read the diff.', preset: 'reviewer', label: 'Diff review' }))
        .toEqual({ kind: 'success', text: 'Started subagent "x" (spawn, child-1).' })
      expect(h.execute).toHaveBeenCalledWith(
        SESSION,
        '/agent\n--preset reviewer\n--label Diff review\n--\nRead the diff.',
        [],
      )

      face.openChild(SESSION, 'child-1', 'continuable')
      expect(h.sidebarRight.openResourceIn).toHaveBeenCalledWith(
        SESSION,
        'dsh-resource://subagentchat/session/child-1?parent=creator-session&mode=continuable',
        { kind: 'subagentchat', preferNewPane: true },
      )

      face.refreshChildren(SESSION)
      expect(h.refreshProjections).toHaveBeenCalledWith(SESSION)
    } finally { await h.fiber.dispose() }
  })

  it('reports a transport rejection as the page outcome', async () => {
    const h = await boot(vi.fn(async () => { throw new Error('connection closed') }))
    try {
      const page = h.registered.find(entry => entry.name === 'sidebar.right.pane.tab')!
      expect(await page.inject!().create(SESSION, { task: 'Read the diff.' }))
        .toEqual({ kind: 'error', text: 'connection closed' })
    } finally { await h.fiber.dispose() }
  })

  it('archives and restores a child through the Workspace service', async () => {
    const h = await boot()
    try {
      const face = h.registered.find(entry => entry.name === 'sidebar.right.pane.tab')!.inject!()
      // The page filters on this exact source, so an archive made anywhere —
      // here or in the Workspace browser — hides the same rows here.
      expect(face.hooks.archived.getSnapshot()).toEqual({ archivedSessionIds: [] })

      expect(await face.archiveChild('child-1')).toEqual({ kind: 'archived' })
      expect(h.workspaces.archiveSession).toHaveBeenCalledWith('child-1')
      expect(face.hooks.archived.getSnapshot()).toEqual({ archivedSessionIds: ['child-1'] })

      expect(await face.unarchiveChild('child-1')).toEqual({ kind: 'restored' })
      expect(h.workspaces.unarchiveSession).toHaveBeenCalledWith('child-1')
      expect(face.hooks.archived.getSnapshot()).toEqual({ archivedSessionIds: [] })
    } finally { await h.fiber.dispose() }
  })

  it('reports a running child instead of stopping it', async () => {
    const h = await boot()
    const refusal = Object.assign(new Error('cannot archive session "child-1": the session is active'), {
      rpcError: { code: 'workspace/session-active' },
    })
    h.workspaces.archiveSession.mockRejectedValueOnce(refusal)
    try {
      const face = h.registered.find(entry => entry.name === 'sidebar.right.pane.tab')!.inject!()
      expect(await face.archiveChild('child-1')).toEqual({ kind: 'running' })
      expect(h.workspaces.archiveSession).toHaveBeenCalledTimes(1)
    } finally { await h.fiber.dispose() }
  })

  it('opens the page from the header entry, in the Session that hosts it', async () => {
    const h = await boot()
    try {
      const action = h.registered.find(entry => entry.name === 'conversation.session.header.actions')!
      action.inject!().open(SESSION)
      expect(h.opened).toEqual([{ sessionId: SESSION, kind: SUBAGENT_CREATOR_KIND, preferNewPane: true }])
      // The in-Session variant is a no-op rather than a throw when no surface is mounted.
      expect(h.sidebarRight.openTab).not.toHaveBeenCalled()
    } finally { await h.fiber.dispose() }
  })

  it('takes every registration back when the plugin is disposed', async () => {
    const h = await boot()
    expect(h.tabs.get(SUBAGENT_CREATOR_KIND)).toBeDefined()
    await h.fiber.dispose()
    expect(h.tabs.get(SUBAGENT_CREATOR_KIND)).toBeUndefined()
    expect(h.registered).toEqual([])
    expect(h.dictionaries.size).toBe(0)
    expect(document.getElementById('dsh-plugin-subagent-creator-styles')).toBeNull()
  })
})
