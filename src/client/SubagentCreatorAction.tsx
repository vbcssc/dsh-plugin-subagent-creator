/**
 * The session header's entry to the creator page.
 *
 * One gesture, no menu: the header is crowded and the page itself is the form,
 * so this is a button that opens (or reveals) the tab for the Session it sits
 * in. It carries no state of its own beyond the pointer, which keeps the band
 * readable at narrow widths.
 */
import type { ReactNode } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { Button, IconUsersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from './locales.ts'
import { css } from './styles.ts'

/** Registration-side business face for the header entry. */
export interface SubagentCreatorActionInjected {
  /**
   * Open the creator page in one Session's right Sidebar.
   * @param sessionId - the Session whose Sidebar receives the tab.
   */
  open(sessionId: SessionId): void
}

/** Full props for the session-header creator entry. */
export type SubagentCreatorActionProps =
  PropsRuntime<'conversation.session.header.actions'>
  & PropsLocale<'subagentCreator'>
  & InjectFace<SubagentCreatorActionInjected>

/**
 * Render the header entry.
 * @param props - the Session, the open action, and the dictionary.
 * @returns the button.
 */
export function SubagentCreatorAction({ sessionId, open, t }: SubagentCreatorActionProps): ReactNode {
  const text = t('header.open')
  return (
    <Button
      variant="toolbar"
      size="sm"
      icon={<IconUsersOutlineRegular />}
      title={text}
      aria-label={text}
      onClick={() => { open(sessionId) }}
      data-subagent-creator-open
    >
      <span className={css.headerLabel}>{text}</span>
    </Button>
  )
}
