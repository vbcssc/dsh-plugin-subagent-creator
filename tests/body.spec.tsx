// @vitest-environment jsdom
/**
 * The creator page: the form, the dispatch it performs, and the child list.
 *
 * The page owns nothing but the form and the outcome line. Every action is a
 * call into the injected face, so the face is a scripted double here and the
 * spec asserts what the page asked for — including that an empty field is
 * omitted rather than sent blank.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { useSyncExternalStore } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { makeTranslate } from './translate.ts'
import { zh } from '../src/client/locales.ts'
import { SubagentCreatorBody } from '../src/client/SubagentCreatorBody.tsx'
import type { SubagentCreatorBodyProps } from '../src/client/SubagentCreatorBody.tsx'
import type { ArchiveOutcome } from '../src/client/archive.ts'
import type { CreatorOutcome } from '../src/client/dispatch.ts'
import type { PresetRosterState } from '../src/client/presets.ts'

afterEach(() => { cleanup() })

const SESSION = 's-1' as SessionId
const t = makeTranslate(zh)

/**
 * Bind one selector hook over a bare snapshot source, as the renderer does.
 * @param source - the observable.
 * @returns the selector hook.
 */
function selectorHook<T>(source: { subscribe(listener: () => void): () => void; getSnapshot(): T }) {
  return function useSelector<S>(selector: (state: T) => S): S {
    return selector(useSyncExternalStore(source.subscribe, source.getSnapshot))
  }
}

/** A roster store over a fixed state. */
function roster(state: PresetRosterState) {
  return { getSnapshot: () => state, subscribe: () => () => {} }
}

/** One child as the projection reports it. */
function child(id: string, mode: 'continuable' | 'one-shot' | 'external' | 'unknown', label?: string) {
  return { id, createdAt: 1, mode, ...label === undefined ? {} : { label } }
}

/**
 * Mount the page over a scripted face.
 * @param options - roster state, catalog entries, and what the dispatch returns.
 * @returns the view and the spies.
 */
function mount(options: {
  roster?: PresetRosterState
  catalog?: unknown[]
  outcome?: CreatorOutcome
  running?: readonly string[]
  archived?: readonly string[]
  archiveOutcome?: ArchiveOutcome
} = {}) {
  const state = options.roster ?? {
    status: 'ready' as const,
    rows: [
      { id: 'reviewer', isDefault: false, name: 'Reviewer' },
      { id: 'broken', isDefault: false, broken: 'its module is missing' },
    ],
    error: '',
  }
  const projections = { [SESSION]: { values: { subagentCatalog: options.catalog ?? [] } } }
  const sessionState = { projectionsBySession: projections, byId: {} }
  const statuses = new Map((options.running ?? []).map(id => [id, { running: true, completionUnread: false, pendingInteraction: undefined }]))
  const loadPresets = vi.fn(async () => {})
  const refreshChildren = vi.fn()
  const openChild = vi.fn()
  const create = vi.fn(async () => options.outcome ?? { kind: 'success' as const, text: 'Started subagent "x" (spawn, child-1).' })
  const archivedState = { archivedSessionIds: options.archived ?? [] }
  const archiveArchive = selectorHook({ getSnapshot: () => archivedState, subscribe: () => () => {} })
  const archiveChild = vi.fn(async () => options.archiveOutcome ?? { kind: 'archived' as const })
  const unarchiveChild = vi.fn(async () => options.archiveOutcome ?? { kind: 'restored' as const })
  const props = {
    sessionId: SESSION,
    useSessions: selectorHook({ getSnapshot: () => sessionState, subscribe: () => () => {} }),
    useSessionStatus: selectorHook({ getSnapshot: () => statuses, subscribe: () => () => {} }),
    usePresets: selectorHook(roster(state)),
    useArchived: archiveArchive,
    loadPresets,
    create,
    openChild,
    refreshChildren,
    archiveChild,
    unarchiveChild,
    t,
  } as unknown as SubagentCreatorBodyProps
  const view = render(<SubagentCreatorBody {...props} />)
  return { view, loadPresets, refreshChildren, openChild, create, archiveChild, unarchiveChild }
}

/** The page's task field. */
function taskField(container: HTMLElement): HTMLTextAreaElement {
  return container.querySelector<HTMLTextAreaElement>('[data-creator-task]')!
}

describe('SubagentCreatorBody', () => {
  it('reads the roster and the child list when it mounts', async () => {
    const h = mount()
    await waitFor(() => { expect(h.loadPresets).toHaveBeenCalledTimes(1) })
    await waitFor(() => { expect(h.refreshChildren).toHaveBeenCalledWith(SESSION) })
  })

  it('offers every preset plus an inherit option, and marks a broken one as unusable', () => {
    const h = mount()
    const select = h.view.container.querySelector<HTMLSelectElement>('[data-creator-preset]')!
    const options = [...select.options]
    expect(options.map(option => option.value)).toEqual(['', 'reviewer', 'broken'])
    expect(options[0]!.textContent).toBe(zh['preset.inherit'])
    expect(options[1]!.textContent).toBe('Reviewer (reviewer)')
    expect(options[2]!.disabled).toBe(true)
    expect(options[2]!.textContent).toContain('its module is missing')
  })

  it('sends the chosen preset, the label, and the task', async () => {
    const h = mount()
    fireEvent.change(h.view.container.querySelector('[data-creator-preset]')!, { target: { value: 'reviewer' } })
    fireEvent.change(h.view.container.querySelector('[data-creator-label]')!, { target: { value: ' Diff review ' } })
    fireEvent.change(taskField(h.view.container), { target: { value: 'Read the diff.' } })
    fireEvent.click(h.view.container.querySelector('[data-creator-start]')!)
    await waitFor(() => { expect(h.create).toHaveBeenCalledTimes(1) })
    expect(h.create).toHaveBeenCalledWith(SESSION, { task: 'Read the diff.', preset: 'reviewer', label: 'Diff review' })
  })

  it('omits the fields left empty instead of sending them blank', async () => {
    const h = mount()
    fireEvent.change(taskField(h.view.container), { target: { value: 'Read the diff.' } })
    fireEvent.click(h.view.container.querySelector('[data-creator-start]')!)
    await waitFor(() => { expect(h.create).toHaveBeenCalledTimes(1) })
    expect(h.create).toHaveBeenCalledWith(SESSION, { task: 'Read the diff.' })
  })

  it('cannot submit an empty task', () => {
    const h = mount()
    const start = h.view.container.querySelector<HTMLButtonElement>('[data-creator-start]')!
    expect(start.disabled).toBe(true)
    fireEvent.change(taskField(h.view.container), { target: { value: '   ' } })
    expect(start.disabled).toBe(true)
    fireEvent.change(taskField(h.view.container), { target: { value: 'x' } })
    expect(start.disabled).toBe(false)
  })

  it('sends the inherit switch and disables the preset select', async () => {
    const h = mount()
    const select = h.view.container.querySelector<HTMLSelectElement>('[data-creator-preset]')!
    fireEvent.change(select, { target: { value: 'reviewer' } })
    expect(select.disabled).toBe(false)
    fireEvent.click(h.view.container.querySelector('[data-creator-inherit]')!)
    expect(select.disabled).toBe(true)
    expect(select.value).toBe('')
    fireEvent.change(taskField(h.view.container), { target: { value: 'Continue the work.' } })
    fireEvent.click(h.view.container.querySelector('[data-creator-start]')!)
    await waitFor(() => { expect(h.create).toHaveBeenCalledTimes(1) })
    expect(h.create).toHaveBeenCalledWith(SESSION, { task: 'Continue the work.', inheritContext: true })
  })

  it('reports the Host sentence, clears the task, and re-reads the children', async () => {
    const h = mount()
    fireEvent.change(taskField(h.view.container), { target: { value: 'Read the diff.' } })
    fireEvent.click(h.view.container.querySelector('[data-creator-start]')!)
    await waitFor(() => {
      expect(h.view.container.querySelector('[data-creator-notice]')?.getAttribute('data-creator-notice')).toBe('success')
    })
    expect(h.view.container.querySelector('[data-creator-notice]')?.textContent).toBe('Started subagent "x" (spawn, child-1).')
    expect(taskField(h.view.container).value).toBe('')
    expect(h.refreshChildren).toHaveBeenCalledTimes(2)
  })

  it('reports a refusal without clearing the task', async () => {
    const h = mount({ outcome: { kind: 'error', text: 'no task: write the instruction after the options' } })
    fireEvent.change(taskField(h.view.container), { target: { value: 'Read the diff.' } })
    fireEvent.click(h.view.container.querySelector('[data-creator-start]')!)
    await waitFor(() => {
      expect(h.view.container.querySelector('[data-creator-notice]')?.getAttribute('data-creator-notice')).toBe('error')
    })
    // The page wraps the Host's sentence in its own lead-in, so a refusal reads
    // as the page speaking and the detail stays the Host's own words.
    expect(h.view.container.querySelector('[data-creator-notice]')?.textContent)
      .toBe(zh['create.failed'].replace('{error}', 'no task: write the instruction after the options'))
    expect(taskField(h.view.container).value).toBe('Read the diff.')
  })

  it('shows an empty state that says what to do, and the count', () => {
    const h = mount()
    const empty = h.view.container.querySelector('[data-creator-empty]')
    expect(empty).not.toBeNull()
    expect(empty?.textContent).toContain(zh['children.empty'])
    expect(empty?.textContent).toContain(zh['children.emptyHint'])
    expect(h.view.container.querySelector('[data-creator-count]')?.textContent).toBe(zh['children.count'].replace('{count}', '0'))
  })

  it('lists each child with its label, mode, and activity', () => {
    const h = mount({
      catalog: [child('c-1', 'continuable', 'Diff review'), child('c-2', 'one-shot')],
      running: ['c-1'],
    })
    const rows = [...h.view.container.querySelectorAll('[data-subagent-child]')]
    expect(rows.map(row => row.getAttribute('data-subagent-child'))).toEqual(['c-1', 'c-2'])
    expect(rows[0]!.textContent).toContain('Diff review')
    expect(rows[0]!.textContent).toContain(zh['mode.continuable'])
    expect(rows[1]!.textContent).toContain('c-2')
    expect(rows[1]!.textContent).toContain(zh['mode.one-shot'])
    expect(rows[0]!.querySelector('[aria-label]')).not.toBeNull()
  })

  it('opens a child beside the page', () => {
    const h = mount({ catalog: [child('c-1', 'continuable', 'Diff review')] })
    fireEvent.click(h.view.getByLabelText(zh['children.open']))
    expect(h.openChild).toHaveBeenCalledWith(SESSION, 'c-1', 'continuable')
  })

  it('offers no open action for a child with no Conversation', () => {
    const h = mount({ catalog: [child('x-1', 'external', 'Outside')] })
    expect(h.view.queryByLabelText(zh['children.open'])).toBeNull()
    expect(h.view.container.textContent).toContain(zh['mode.external'])
  })

  it('re-reads the children on demand', async () => {
    const h = mount()
    await waitFor(() => { expect(h.refreshChildren).toHaveBeenCalledTimes(1) })
    fireEvent.click(h.view.getByLabelText(zh['children.refresh']))
    expect(h.refreshChildren).toHaveBeenCalledTimes(2)
  })

  it('hides an archived child until the page is asked to show archived rows', () => {
    const h = mount({ catalog: [child('c-1', 'continuable', 'Kept'), child('c-2', 'one-shot', 'Shelved')], archived: ['c-2'] })
    expect([...h.view.container.querySelectorAll('[data-subagent-child]')]
      .map(row => row.getAttribute('data-subagent-child'))).toEqual(['c-1'])
    expect(h.view.container.querySelector('[data-creator-count]')?.textContent)
      .toBe(zh['children.count'].replace('{count}', '1'))

    fireEvent.click(h.view.getByLabelText(zh['children.showArchived'].replace('{count}', '1')))
    const rows = [...h.view.container.querySelectorAll('[data-subagent-child]')]
    expect(rows.map(row => row.getAttribute('data-subagent-child'))).toEqual(['c-1', 'c-2'])
    expect(rows[1]!.getAttribute('data-subagent-archived')).toBe('true')
  })

  it('archives a child from its row and restores it from there', async () => {
    const h = mount({
      catalog: [child('c-1', 'continuable', 'Diff review'), child('c-2', 'one-shot', 'Shelved')],
      archived: ['c-2'],
    })
    // c-2 is archived and therefore hidden, so the visible row action is c-1's.
    const archive = h.view.getAllByLabelText(zh['children.archive'])
    expect(archive).toHaveLength(1)
    fireEvent.click(archive[0]!)
    await waitFor(() => { expect(h.archiveChild).toHaveBeenCalledWith('c-1') })

    fireEvent.click(h.view.getByLabelText(zh['children.showArchived'].replace('{count}', '1')))
    fireEvent.click(h.view.getByLabelText(zh['children.unarchive']))
    await waitFor(() => { expect(h.unarchiveChild).toHaveBeenCalledWith('c-2') })
  })

  it('cannot open an archived child until it is restored', () => {
    const h = mount({ catalog: [child('c-1', 'continuable', 'Shelved')], archived: ['c-1'] })
    fireEvent.click(h.view.getByLabelText(zh['children.showArchived'].replace('{count}', '1')))
    expect(h.view.queryByLabelText(zh['children.open'])).toBeNull()
  })

  it('says the list is all archived rather than that it never had children', () => {
    const h = mount({ catalog: [child('c-1', 'continuable', 'Shelved')], archived: ['c-1'] })
    const empty = h.view.container.querySelector('[data-creator-empty]')
    expect(empty?.textContent).toContain(zh['children.allArchived'])
  })

  it('says a running child has to stop before it can be archived', async () => {
    const h = mount({
      catalog: [child('c-1', 'continuable', 'Diff review')],
      running: ['c-1'],
      archiveOutcome: { kind: 'running' },
    })
    fireEvent.click(h.view.getByLabelText(zh['children.archive']))
    await waitFor(() => {
      expect(h.view.container.querySelector('[data-creator-archive-notice]')?.getAttribute('data-creator-archive-notice'))
        .toBe('running')
    })
    expect(h.view.container.textContent).toContain(zh['children.archiveRunning'])
  })

  it('reports an archive failure with the Host text', async () => {
    const h = mount({
      catalog: [child('c-1', 'continuable', 'Diff review')],
      archiveOutcome: { kind: 'failed', text: 'no such session' },
    })
    fireEvent.click(h.view.getByLabelText(zh['children.archive']))
    await waitFor(() => {
      expect(h.view.container.textContent).toContain(zh['children.archiveFailed'].replace('{error}', 'no such session'))
    })
  })

  it('reports a failed roster read and offers a retry', async () => {
    const h = mount({ roster: { status: 'error', rows: [], error: 'UNAVAILABLE: no host' } })
    await waitFor(() => { expect(h.loadPresets).toHaveBeenCalledTimes(1) })
    expect(h.view.container.querySelector('[data-creator-notice]')?.textContent)
      .toBe(zh['preset.failed'].replace('{error}', 'UNAVAILABLE: no host'))
    fireEvent.click(h.view.container.querySelector('[data-creator-retry]')!)
    expect(h.loadPresets).toHaveBeenCalledTimes(2)
  })

  it('drops a preset the roster stopped offering instead of submitting it', async () => {
    const h = mount({ roster: { status: 'ready', rows: [], error: '' } })
    const select = h.view.container.querySelector<HTMLSelectElement>('[data-creator-preset]')!
    expect(select.value).toBe('')
    fireEvent.change(taskField(h.view.container), { target: { value: 'Read the diff.' } })
    fireEvent.click(h.view.container.querySelector('[data-creator-start]')!)
    await waitFor(() => { expect(h.create).toHaveBeenCalledTimes(1) })
    expect(h.create).toHaveBeenCalledWith(SESSION, { task: 'Read the diff.' })
  })
})
