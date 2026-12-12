// @vitest-environment jsdom
/** The header entry: one press, one open, and a name for assistive technology. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { makeTranslate } from './translate.ts'
import { zh } from '../src/client/locales.ts'
import { SubagentCreatorAction } from '../src/client/SubagentCreatorAction.tsx'
import type { SubagentCreatorActionProps } from '../src/client/SubagentCreatorAction.tsx'

afterEach(() => { cleanup() })

const SESSION = 's-1' as SessionId

/**
 * Mount the entry over a scripted open action.
 * @returns the view and the spy.
 */
function mount() {
  const open = vi.fn()
  const props = { sessionId: SESSION, open, t: makeTranslate(zh) } as unknown as SubagentCreatorActionProps
  return { view: render(<SubagentCreatorAction {...props} />), open }
}

describe('SubagentCreatorAction', () => {
  it('names itself for both the tooltip and assistive technology', () => {
    const h = mount()
    const button = h.view.getByRole('button', { name: zh['header.open'] })
    expect(button.getAttribute('title')).toBe(zh['header.open'])
    expect(button.textContent).toBe(zh['header.open'])
  })

  it('opens the page for its own Session', () => {
    const h = mount()
    fireEvent.click(h.view.getByRole('button', { name: zh['header.open'] }))
    expect(h.open).toHaveBeenCalledTimes(1)
    expect(h.open).toHaveBeenCalledWith(SESSION)
  })
})
