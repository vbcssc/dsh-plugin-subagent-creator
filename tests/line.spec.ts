/** The line the page dispatches, and how the Host's grammar reads it back. */
import { describe, expect, it } from 'vitest'
import { parseAgentLine } from '../src/agent-line.ts'
import { composeAgentLine } from '../src/client/line.ts'

describe('composeAgentLine', () => {
  it('writes a bare task after the terminator', () => {
    expect(composeAgentLine({ task: 'Read the diff.' })).toBe('/agent\n--\nRead the diff.')
  })

  it('writes the preset and the label as their own lines', () => {
    expect(composeAgentLine({ task: 'Read the diff.', preset: 'reviewer', label: 'Diff review' }))
      .toBe('/agent\n--preset reviewer\n--label Diff review\n--\nRead the diff.')
  })

  it('drops an option whose field is blank', () => {
    expect(composeAgentLine({ task: 'Read the diff.', preset: '  ', label: '' }))
      .toBe('/agent\n--\nRead the diff.')
  })

  it('writes --inherit-context as its own line', () => {
    expect(composeAgentLine({ task: 'Read the diff.', inheritContext: true }))
      .toBe('/agent\n--inherit-context\n--\nRead the diff.')
  })

  it('keeps a value with spaces on one line', () => {
    expect(composeAgentLine({ task: 'x', label: 'Review  the\ndiff' }))
      .toBe('/agent\n--label Review  the diff\n--\nx')
  })

  it('round-trips a task that itself starts with an option-looking line', () => {
    const task = '--preset is mentioned in this task'
    const parsed = parseAgentLine(composeAgentLine({ task }).slice('/agent'.length))
    expect(parsed).toEqual({ kind: 'request', request: { task, label: task } })
  })

  it('round-trips a multi-line task unchanged', () => {
    const task = 'First line.\n\nSecond paragraph with -- inside.'
    const parsed = parseAgentLine(composeAgentLine({ task, preset: 'reviewer', label: 'Two parts' }).slice(7))
    expect(parsed).toEqual({ kind: 'request', request: { task, preset: 'reviewer', label: 'Two parts' } })
  })

  it('round-trips the inherit switch', () => {
    const task = 'Continue the work.'
    const parsed = parseAgentLine(composeAgentLine({ task, label: 'Next step', inheritContext: true }).slice(7))
    expect(parsed).toEqual({
      kind: 'request',
      request: { task, label: 'Next step', inheritContext: true },
    })
  })
})
