/**
 * Browser half: the creator page, its tab type, and the header entry that opens
 * it.
 *
 * Everything the page needs beyond the shell's standard Session props arrives
 * through this registration's injected face — the preset roster store, the
 * dispatch, and two navigation calls — because a slot component never reads a
 * Context of its own.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import { SUBAGENT_CREATOR_ID, SUBAGENT_CREATOR_KIND, subagentCreatorDefinition } from './definition.tsx'
import { archiveRefusal } from './archive.ts'
import { SubagentCreatorAction, type SubagentCreatorActionInjected } from './SubagentCreatorAction.tsx'
import { SubagentCreatorBody, type SubagentCreatorInjected } from './SubagentCreatorBody.tsx'
import { chatAddress, type ChatMode } from './chat-address.ts'
import { commandOutcome } from './dispatch.ts'
import { composeAgentLine } from './line.ts'
import { createPresetRoster } from './presets.ts'
import { injectStyles } from './styles.ts'
import { de, en, es, fr, ja, NS, pt, ru, zh } from './locales.ts'

export { SUBAGENT_CREATOR_ID, SUBAGENT_CREATOR_KIND } from './definition.tsx'
export type { SubagentCreatorActionInjected, SubagentCreatorActionProps } from './SubagentCreatorAction.tsx'
export type { SubagentCreatorBodyProps, SubagentCreatorInjected } from './SubagentCreatorBody.tsx'

/** Required services: the two registries this plugin contributes to, and the Remote calls it makes. */
export const inject = [
  'slots',
  'locale',
  'sidebarRightTabs',
  'sidebarRight',
  'sessions',
  'workspaces',
  'remote',
  'remote.commands',
  'remote.agentPresets',
]

/**
 * Client plugin body: dictionaries, the stylesheet, the tab type, its page, and
 * the header entry.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'subagent-creator: dictionaries')
  ctx.effect(() => injectStyles(), 'subagent-creator: stylesheet')

  // One roster for every open creator tab: a second tab shows what the first
  // read instead of asking the Host again.
  const roster = createPresetRoster(() => ctx.remote.agentPresets.list())

  const pageInjected = (): SubagentCreatorInjected => ({
    hooks: {
      presets: roster.state,
      // The same source the Workspace browser filters on, so "archived" means
      // one thing in both surfaces instead of a page-local bookkeeping copy.
      archived: ctx.workspaces.list,
    },
    loadPresets: () => roster.load(),
    archiveChild: async (childSessionId: SessionId) => {
      try {
        await ctx.workspaces.archiveSession(childSessionId)
        return { kind: 'archived' }
      } catch (error: unknown) {
        // A child still working is the one refusal worth its own wording: the
        // Host names what runs and asks to stop it, which this page cannot do.
        return archiveRefusal(error)
      }
    },
    unarchiveChild: async (childSessionId: SessionId) => {
      try {
        await ctx.workspaces.unarchiveSession(childSessionId)
        return { kind: 'restored' }
      } catch (error: unknown) {
        return archiveRefusal(error)
      }
    },
    create: async (parentSessionId: SessionId, request) => {
      let result
      try {
        result = await ctx.remote.commands.execute(parentSessionId, composeAgentLine(request), [])
      } catch (error: unknown) {
        return { kind: 'error', text: error instanceof Error ? error.message : String(error) }
      }
      return commandOutcome(result)
    },
    openChild: (parentSessionId: SessionId, childSessionId: string, mode: ChatMode) => {
      // In-Session variant: the acting tab is in this Session, so a missing
      // surface is a no-op rather than a throw a click cannot recover from.
      ctx.sidebarRight.openResourceIn(parentSessionId, chatAddress(parentSessionId, childSessionId, mode), {
        kind: 'subagentchat',
        preferNewPane: true,
      })
    },
    refreshChildren: (parentSessionId: SessionId) => { void ctx.sessions.refreshProjections(parentSessionId) },
  })

  ctx.effect(() => ctx.sidebarRightTabs.register(subagentCreatorDefinition(t)), 'subagent-creator: tab type')
  ctx.effect(
    () => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
      name: 'sidebar.right.pane.tab',
      key: SUBAGENT_CREATOR_ID,
      locale: NS,
      inject: pageInjected,
    }, SubagentCreatorBody)),
    'subagent-creator: page',
  )

  const actionInjected = (): SubagentCreatorActionInjected => ({
    open: (sessionId: SessionId) => {
      ctx.sidebarRight.openTabIn(sessionId, SUBAGENT_CREATOR_KIND, { preferNewPane: true })
    },
  })
  ctx.effect(
    () => ctx.slots.inject(
      'conversation.session.header.actions',
      () => ctx.slots.register({
        name: 'conversation.session.header.actions',
        id: 'subagent-creator',
        // Immediately right of the preset label (-10), before the catalog (10)
        // and background tasks (20): creating a child is an act on this Session.
        order: 0,
        locale: NS,
        inject: actionInjected,
      }, SubagentCreatorAction),
    ),
    'subagent-creator: header entry',
  )
}
