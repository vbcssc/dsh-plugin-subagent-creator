/** The `/agent` line grammar: options one per line, then the task. */
import { describe, expect, it } from 'vitest'
import { deriveLabel, parseAgentLine } from '../src/agent-line.ts'

/** Narrow one parse to its request, failing loudly when it is not one. */
function request(rawInput: string) {
  const parsed = parseAgentLine(rawInput)
  if (parsed.kind !== 'request') throw new Error(`expected a request, got: ${parsed.error}`)
  return parsed.request
}

/** Narrow one parse to its error. */
function error(rawInput: string): string {
  const parsed = parseAgentLine(rawInput)
  if (parsed.kind !== 'error') throw new Error('expected a refusal')
  return parsed.error
}

describe('parseAgentLine', () => {
  it('reads a bare task and derives its label from the first line', () => {
    expect(request('Summarise the failing test.')).toEqual({
      task: 'Summarise the failing test.',
      label: 'Summarise the failing test.',
    })
  })

  it('keeps a multi-line task whole', () => {
    const task = 'First line.\n\nSecond paragraph.'
    expect(request(task).task).toBe(task)
  })

  it('reads one option per line, in either order', () => {
    expect(request('--preset reviewer\n--label Diff review\nRead the diff.')).toEqual({
      task: 'Read the diff.',
      preset: 'reviewer',
      label: 'Diff review',
    })
    expect(request('--label Diff review\n--preset reviewer\nRead the diff.').preset).toBe('reviewer')
  })

  it('lets the terminator end the options so the task may start with --', () => {
    expect(request('--preset reviewer\n--\n--flag is part of the task')).toEqual({
      task: '--flag is part of the task',
      preset: 'reviewer',
      label: '--flag is part of the task',
    })
  })

  it('reads a one-line form: an option, the terminator, then the task', () => {
    expect(request('--label Composer child -- Say pong')).toEqual({
      task: 'Say pong',
      label: 'Composer child',
    })
  })

  it('refuses a second option on one line instead of swallowing it into the first value', () => {
    expect(error('--preset reviewer --label Diff review -- Read the diff.'))
      .toBe('one option per line: put --label on its own line')
  })

  it('takes the task from the following line when the terminator ends the line', () => {
    expect(request('--label Diff review --\nRead the diff.\nAnd the test.')).toEqual({
      task: 'Read the diff.\nAnd the test.',
      label: 'Diff review',
    })
  })

  it('reads the one-line form with no options', () => {
    expect(request('-- Read the diff.')).toEqual({ task: 'Read the diff.', label: 'Read the diff.' })
  })

  it('reports an option with no value when the terminator follows it directly', () => {
    expect(error('--preset -- Read the diff.')).toBe('--preset needs its value on the same line')
  })

  it('treats a first line starting with -- as an option, not a task', () => {
    expect(error('--nope value\nRead the diff.')).toBe(
      'unknown option "--nope"; this command reads --preset, --label, and --inherit-context',
    )
  })

  it('refuses an option whose value is missing', () => {
    expect(error('--preset\nRead the diff.')).toBe('--preset needs its value on the same line')
  })

  it('refuses a line with no task', () => {
    expect(error('')).toBe('no task: write the instruction after the options')
    expect(error('--preset reviewer\n  \n')).toBe('no task: write the instruction after the options')
  })

  it('ignores blank lines between options', () => {
    expect(request('\n\n--preset reviewer\n\nRead the diff.\n')).toEqual({
      task: 'Read the diff.',
      preset: 'reviewer',
      label: 'Read the diff.',
    })
  })

  it('prefers a supplied label over the derived one', () => {
    expect(request('--label Review\nA much longer task text.').label).toBe('Review')
  })

  it('reads CRLF input', () => {
    expect(request('--preset reviewer\r\nRead the diff.')).toEqual({
      task: 'Read the diff.',
      preset: 'reviewer',
      label: 'Read the diff.',
    })
  })

  it('reads --inherit-context as a switch, alone or with a label', () => {
    expect(request('--inherit-context\nRead the diff.')).toEqual({
      task: 'Read the diff.',
      label: 'Read the diff.',
      inheritContext: true,
    })
    expect(request('--label Next step\n--inherit-context\nRead the diff.')).toEqual({
      task: 'Read the diff.',
      label: 'Next step',
      inheritContext: true,
    })
  })

  it('refuses --inherit-context together with --preset instead of dropping one', () => {
    expect(error('--preset reviewer\n--inherit-context\nRead the diff.'))
      .toBe('--inherit-context cannot be combined with --preset: a child that inherits this '
        + 'conversation also inherits its composition, so it cannot take a preset of its own')
  })

  it('refuses a value on --inherit-context', () => {
    expect(error('--inherit-context yes\nRead the diff.')).toBe('--inherit-context takes no value')
  })

  it('refuses a second option crowded onto the inherit line', () => {
    expect(error('--label Next --inherit-context -- Read the diff.'))
      .toBe('one option per line: put --inherit-context on its own line')
  })
})

describe('deriveLabel', () => {
  it('uses the first non-blank line', () => {
    expect(deriveLabel('\n\n  Rename the helper.  \nThen run the tests.')).toBe('Rename the helper.')
  })

  it('clips a long first line with an ellipsis', () => {
    const label = deriveLabel('x'.repeat(120))
    expect(label).toHaveLength(60)
    expect(label.endsWith('\u2026')).toBe(true)
  })

  it('returns a short single line unchanged', () => {
    expect(deriveLabel('Check the logs.')).toBe('Check the logs.')
  })
})
