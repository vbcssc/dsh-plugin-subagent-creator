/**
 * The `subagent-creator` page: pick a preset, describe the task, start a child
 * Agent, and watch the children this Session already has.
 *
 * The page composes the same `/agent` line a person could type, so the Host's
 * command is the only creation path and the page reports whatever the Host
 * said. Nothing here tracks a child: the catalog below is the parent Session's
 * own projection, refreshed through the Session store.
 */
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SubagentCatalogEntry } from '@deepseek-ai/dsh-subagent/client'
import {
  Button,
  IconArchiveOutlineRegular,
  IconChevronRightOutlineRegular,
  IconPlusOutlineRegular,
  IconRefreshOutlineRegular,
  IconUnarchiveOutlineRegular,
  StateDot,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ArchiveOutcome, ArchiveState } from './archive.ts'
import type { ChatMode } from './chat-address.ts'
import type { CreatorRequest } from './line.ts'
import type { CreatorOutcome } from './dispatch.ts'
import type { PresetRosterState } from './presets.ts'
import type {} from './locales.ts'
import { css } from './styles.ts'

/** Registration-side business face of the creator page. */
export interface SubagentCreatorInjected {
  hooks: {
    /** Preset roster shared by every open creator tab; the renderer binds it as `usePresets`. */
    presets: {
      getSnapshot(): PresetRosterState
      subscribe(listener: () => void): () => void
    }
    /** Registry-global archive set; the renderer binds it as `useArchived`. */
    archived: {
      getSnapshot(): ArchiveState
      subscribe(listener: () => void): () => void
    }
  }
  /**
   * Read the preset roster.
   * @returns when the read settles.
   */
  loadPresets(): Promise<void>
  /**
   * Dispatch one request through the Host's `/agent` command.
   * @param parentSessionId - the Session the command runs in.
   * @param request - the task and the options the form supplied.
   * @returns the Host's report.
   */
  create(parentSessionId: SessionId, request: CreatorRequest): Promise<CreatorOutcome>
  /**
   * Show one child Conversation beside this page.
   * @param parentSessionId - the Session that owns the child.
   * @param childSessionId - the child to open.
   * @param mode - the child's lifecycle mode, kept for restoring the address.
   */
  openChild(parentSessionId: SessionId, childSessionId: string, mode: ChatMode): void
  /**
   * Re-read this parent Session's subagent catalog.
   * @param parentSessionId - the Session whose children to refresh.
   */
  refreshChildren(parentSessionId: SessionId): void
  /**
   * Archive one child, hiding it from every Workspace grouping surface.
   * @param childSessionId - the child to archive.
   * @returns the settlement, including the Host's running-work refusal.
   */
  archiveChild(childSessionId: SessionId): Promise<ArchiveOutcome>
  /**
   * Restore one archived child.
   * @param childSessionId - the child to restore.
   * @returns the settlement.
   */
  unarchiveChild(childSessionId: SessionId): Promise<ArchiveOutcome>
}

/** Props of the page body: the addressed Session, the injected roster and actions, and the dictionary. */
export type SubagentCreatorBodyProps =
  & Pick<PropsRuntime<'sidebar.right.pane.tab'>, 'sessionId' | 'useSessions' | 'useSessionStatus'>
  & InjectFace<SubagentCreatorInjected>
  & PropsLocale<'subagentCreator'>

/** The roster row as the select needs it, with the id the Host accepts. */
interface PresetChoice {
  readonly id: string
  readonly label: string
  readonly broken: string | undefined
}

/**
 * Turn roster rows into select options, naming each one the way its author did.
 * @param state - the roster snapshot.
 * @returns one option per row, in Host order.
 */
function presetChoices(state: PresetRosterState): PresetChoice[] {
  return state.rows.map(row => ({
    id: row.id,
    label: row.name === undefined || row.name === row.id ? row.id : row.name + ' (' + row.id + ')',
    broken: row.broken,
  }))
}

/**
 * Name one entry's lifecycle mode in the current language.
 * @param mode - the catalog entry's mode.
 * @param t - the page's dictionary.
 * @returns the mode's display text.
 */
function modeLabel(mode: SubagentCatalogEntry['mode'], t: PropsLocale<'subagentCreator'>['t']): string {
  switch (mode) {
    case 'continuable': return t('mode.continuable')
    case 'one-shot': return t('mode.one-shot')
    case 'external': return t('mode.external')
    case 'unknown': return t('mode.unknown')
  }
}

/**
 * Render one catalog entry with its open and archive actions.
 *
 * An external child has no Conversation in this deployment, so its row states
 * what it is and offers no open action rather than a button that would fail.
 * An archived child stays listed only while the page is asked to show archived
 * rows, and it cannot be opened until restored — matching the Workspace
 * browser, where archived rows are inert until unarchived.
 * @param props - the entry, its running and archived state, and the callbacks.
 * @returns the list item.
 */
function ChildRow({
  entry, running, archived, t, onOpen, onArchive,
}: {
  readonly entry: SubagentCatalogEntry
  readonly running: boolean
  readonly archived: boolean
  readonly t: PropsLocale<'subagentCreator'>['t']
  readonly onOpen: () => void
  readonly onArchive: () => void
}): ReactNode {
  const label = entry.label ?? entry.id
  const openable = entry.mode !== 'external' && !archived
  return (
    <li className={css.child} data-subagent-child={entry.id} data-subagent-archived={archived ? 'true' : undefined}>
      <div className={css.childHead}>
        {running && <StateDot state="ongoing" />}
        <span
          className={css.childLabel + (archived ? ' ' + css.childLabelArchived : '')}
          title={label}
        >
          {label}
        </span>
        <span className={css.childMeta}>{modeLabel(entry.mode, t)}</span>
        <span className={css.childActions}>
          {openable && (
            <Tooltip label={t('children.open')}>
              <Button variant="ghost" size="sm" aria-label={t('children.open')} onClick={onOpen}>
                <IconChevronRightOutlineRegular />
              </Button>
            </Tooltip>
          )}
          <Tooltip label={t(archived ? 'children.unarchive' : 'children.archive')}>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t(archived ? 'children.unarchive' : 'children.archive')}
              onClick={onArchive}
              data-subagent-archive={archived ? 'restore' : 'archive'}
            >
              {archived ? <IconUnarchiveOutlineRegular /> : <IconArchiveOutlineRegular />}
            </Button>
          </Tooltip>
        </span>
      </div>
    </li>
  )
}

/**
 * Render the creator page.
 * @param props - the tab's runtime, the injected roster and actions, and the dictionary.
 * @returns the page.
 */
export function SubagentCreatorBody(props: SubagentCreatorBodyProps): ReactNode {
  const {
    sessionId, useSessions, useSessionStatus, usePresets, useArchived,
    loadPresets, create, openChild, refreshChildren, archiveChild, unarchiveChild, t,
  } = props
  const roster = usePresets(state => state)
  const choices = useMemo(() => presetChoices(roster), [roster])
  const catalog = useSessions(state => state.projectionsBySession[sessionId]?.values.subagentCatalog)
  const archivedIds = useArchived(state => state.archivedSessionIds)
  const statuses = useSessionStatus(value => value)
  const [preset, setPreset] = useState('')
  const [label, setLabel] = useState('')
  const [task, setTask] = useState('')
  const [inheritContext, setInheritContext] = useState(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<CreatorOutcome>()
  const [showArchived, setShowArchived] = useState(false)
  const [archiveOutcome, setArchiveOutcome] = useState<ArchiveOutcome>()

  useEffect(() => {
    // Every mount reads once; a tab opened while another is open joins that read.
    void loadPresets().then(() => { refreshChildren(sessionId) })
  }, [loadPresets, refreshChildren, sessionId])

  // A preset the roster stopped offering cannot be submitted: the Host would
  // refuse the composition, and the select would show a value with no option.
  // Inheriting the conversation also inherits its composition, so the Host
  // refuses a preset alongside it; the select is disabled rather than letting
  // the form compose a line the grammar will reject.
  const selected = inheritContext ? '' : choices.some(choice => choice.id === preset) ? preset : ''
  const canSubmit = task.trim() !== '' && !busy

  const submit = async (): Promise<void> => {
    if (!canSubmit) return
    setBusy(true)
    setOutcome(undefined)
    const request: CreatorRequest = {
      task,
      ...selected === '' ? {} : { preset: selected },
      ...label.trim() === '' ? {} : { label: label.trim() },
      ...inheritContext ? { inheritContext: true } : {},
    }
    const result = await create(sessionId, request)
    setOutcome(result)
    setBusy(false)
    // A child that started appears in the catalog only after the Host folds the
    // descriptor, so the list is re-read rather than predicted.
    if (result.kind === 'success') {
      setTask('')
      refreshChildren(sessionId)
    }
  }

  const entries = catalog ?? []
  // The archive set is registry-global, so this page hides the same rows the
  // Workspace browser would: archived children stay out of the list until the
  // operator asks to see them.
  const hiddenCount = entries.filter(entry => archivedIds.includes(entry.id)).length
  const listed = entries.filter(entry => showArchived || !archivedIds.includes(entry.id))
  const settleArchive = async (
    childSessionId: SessionId,
    run: (id: SessionId) => Promise<ArchiveOutcome>,
  ): Promise<void> => {
    setArchiveOutcome(await run(childSessionId))
  }
  return (
    <div className={css.page} data-subagent-creator>
      <form
        className={css.form}
        data-subagent-creator-form
        onSubmit={(event) => { event.preventDefault(); void submit() }}
      >
        <div className={css.row}>
          <label className={css.field}>
            <span className={css.fieldLabel}>{t('preset.label')}</span>
            <select
              className={css.select}
              value={selected}
              disabled={roster.status === 'loading' || inheritContext}
              aria-label={t('preset.label')}
              onChange={(event) => { setPreset(event.target.value) }}
              data-creator-preset
            >
              <option value="">{t('preset.inherit')}</option>
              {choices.map(choice => (
                <option key={choice.id} value={choice.id} disabled={choice.broken !== undefined}>
                  {choice.broken === undefined ? choice.label : choice.label + ' \u2014 ' + choice.broken}
                </option>
              ))}
            </select>
          </label>
          <label className={css.field}>
            <span className={css.fieldLabel}>{t('label.label')}</span>
            <input
              type="text"
              className={css.input}
              value={label}
              placeholder={t('label.placeholder')}
              aria-label={t('label.label')}
              onChange={(event) => { setLabel(event.target.value) }}
              data-creator-label
            />
          </label>
        </div>
        <label className={css.check}>
          <input
            type="checkbox"
            className={css.checkbox}
            checked={inheritContext}
            onChange={(event) => { setInheritContext(event.target.checked) }}
            data-creator-inherit
          />
          <span className={css.checkText}>
            <span className={css.checkLabel}>{t('inherit.label')}</span>
            <span className={css.checkHint}>{t('inherit.hint')}</span>
          </span>
        </label>
        <label className={css.field}>
          <span className={css.fieldLabel}>{t('task.label')}</span>
          <textarea
            className={css.textarea}
            value={task}
            rows={6}
            placeholder={t('task.placeholder')}
            aria-label={t('task.label')}
            onChange={(event) => { setTask(event.target.value) }}
            data-creator-task
          />
        </label>
        <div className={css.actions}>
          <span
            className={css.notice + (outcome?.kind === 'error' ? ' ' + css.noticeError : '')}
            role="status"
            data-creator-notice={outcome?.kind ?? 'idle'}
          >
            {noticeText(roster, outcome, t)}
          </span>
          {roster.status === 'error' && (
            <Button variant="ghost" size="sm" onClick={() => { void loadPresets() }} data-creator-retry>
              {t('preset.retry')}
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            size="sm"
            icon={<IconPlusOutlineRegular />}
            disabled={!canSubmit}
            data-creator-start
          >
            {busy ? t('creating') : t('create')}
          </Button>
        </div>
      </form>
      <div className={css.section}>
        <div className={css.sectionHead}>
          <span className={css.sectionTitle}>{t('children.label')}</span>
          <span className={css.sectionCount} data-creator-count>
            {t('children.count', { count: listed.length })}
          </span>
          {hiddenCount > 0 && (
            <label className={css.showArchived} data-creator-show-archived>
              <input
                type="checkbox"
                className={css.checkbox}
                checked={showArchived}
                onChange={(event) => { setShowArchived(event.target.checked) }}
              />
              <span>{t('children.showArchived', { count: hiddenCount })}</span>
            </label>
          )}
          <Tooltip label={t('children.refresh')}>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t('children.refresh')}
              onClick={() => { refreshChildren(sessionId) }}
              data-creator-refresh
            >
              <IconRefreshOutlineRegular />
            </Button>
          </Tooltip>
        </div>
        {entries.length > 0 && (
          <span
            className={css.notice + (archiveOutcome?.kind === 'failed' || archiveOutcome?.kind === 'running'
              ? ' ' + css.noticeError
              : '')}
            role="status"
            data-creator-archive-notice={archiveOutcome?.kind ?? 'idle'}
          >
            {archiveNotice(archiveOutcome, t)}
          </span>
        )}
        {listed.length === 0
          ? (
            <div className={css.empty} data-creator-empty>
              <p className={css.emptyTitle}>{t(entries.length === 0 ? 'children.empty' : 'children.allArchived')}</p>
              <p className={css.emptyHint}>{t('children.emptyHint')}</p>
            </div>
            )
          : (
            <ul className={css.list} aria-label={t('children.label')}>
              {listed.map(entry => (
                <ChildRow
                  key={entry.id}
                  entry={entry}
                  running={statuses.get(entry.id)?.running === true}
                  archived={archivedIds.includes(entry.id)}
                  t={t}
                  onOpen={() => {
                    if (entry.mode === 'external') return
                    openChild(sessionId, entry.id, entry.mode)
                  }}
                  onArchive={() => {
                    void settleArchive(
                      entry.id,
                      archivedIds.includes(entry.id) ? unarchiveChild : archiveChild,
                    )
                  }}
                />
              ))}
            </ul>
            )}
      </div>
    </div>
  )
}

/**
 * Choose the line under the child list: what the last archive attempt settled as.
 * @param outcome - the last archive or restore, when there is one.
 * @param t - the page's dictionary.
 * @returns the notice text, or nothing before the first attempt.
 */
function archiveNotice(
  outcome: ArchiveOutcome | undefined,
  t: PropsLocale<'subagentCreator'>['t'],
): string {
  if (outcome === undefined) return ''
  switch (outcome.kind) {
    case 'archived': return t('children.archived')
    case 'restored': return t('children.restored')
    case 'running': return t('children.archiveRunning')
    case 'failed': return t('children.archiveFailed', { error: outcome.text })
  }
}

/**
 * Choose the one line under the form: what just happened, or what the roster is doing.
 * @param roster - the roster snapshot.
 * @param outcome - the last dispatch, when there is one.
 * @param t - the page's dictionary.
 * @returns the notice text.
 */
function noticeText(
  roster: PresetRosterState,
  outcome: CreatorOutcome | undefined,
  t: PropsLocale<'subagentCreator'>['t'],
): string {
  if (outcome !== undefined) return outcome.kind === 'success' ? outcome.text : t('create.failed', { error: outcome.text })
  if (roster.status === 'error') return t('preset.failed', { error: roster.error })
  if (roster.status === 'loading') return t('preset.loading')
  return ''
}
