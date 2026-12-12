/**
 * The `/agent` line grammar.
 *
 * A human types this line, and the creator page composes the same line, so the
 * grammar is line-oriented rather than quoted: every option occupies its own
 * line, and the first line that is not an option starts the task. A label with
 * spaces therefore needs no quoting, and a task may span as many lines as the
 * prompt does.
 *
 * ```text
 * /agent
 * --preset reviewer
 * --label Review the diff
 * Read the diff of the last commit and report what changed.
 * ```
 *
 * A line reading exactly `--` ends the options, so a task whose first line
 * starts with `--` stays a task. The same token ends them mid-line, which is
 * what makes the compact form people type into the composer work:
 *
 * ```text
 * /agent --label Review the diff -- Read the last commit's diff.
 * ```
 *
 * Without that token an option's value runs to the end of its line, so a label
 * may contain spaces. One line therefore carries one option: a second flag on
 * the same line is refused rather than swallowed into the first option's value,
 * because a silently misread label is worse than being asked for a newline.
 *
 * `--inherit-context` is a switch, not a valued option: it asks for the child
 * to be seeded with this conversation's completed turns. The backend that seeds
 * a child cannot also compose it with an independent preset (a forked child
 * already inherits its parent's composition), so the two are refused together
 * rather than silently dropping one.
 */

/** One parsed request: the task, and the options the line supplied. */
export interface AgentLineRequest {
  /** Instruction handed to the child as its user message. */
  readonly task: string
  /** Preset the child composes with; absent when the line names none. */
  readonly preset?: string
  /** Catalog label for the child; derived from the task's first line when absent. */
  readonly label: string
  /** Whether the child is seeded with this conversation's completed turns. */
  readonly inheritContext?: boolean
}

/** Outcome of reading one `/agent` line. */
export type AgentLineParse =
  | { readonly kind: 'request'; readonly request: AgentLineRequest }
  | { readonly kind: 'error'; readonly error: string }

/** Longest derived label, so a catalog row stays one readable line. */
const MAX_LABEL = 60

/** Options the grammar accepts, mapped to the request field each one fills. */
const OPTIONS: Readonly<Record<string, 'preset' | 'label'>> = {
  '--preset': 'preset',
  '--label': 'label',
}

/** Switch options: present or absent, never carrying a value. */
const SWITCHES: Readonly<Record<string, 'inheritContext'>> = {
  '--inherit-context': 'inheritContext',
}

/**
 * Read one `/agent` line.
 * @param rawInput - the text following the command name, exactly as dispatched.
 * @returns the request, or the reason the line cannot start a subagent.
 */
export function parseAgentLine(rawInput: string): AgentLineParse {
  const lines = rawInput.split(/\r?\n/u)
  const options = new Map<'preset' | 'label', string>()
  const switches = new Set<'inheritContext'>()
  /** Text the terminator pushed onto the task, when it ended the options mid-line. */
  let inline: string | undefined
  let index = 0
  while (index < lines.length) {
    const line = (lines[index] ?? '').trim()
    if (line === '') {
      index += 1
      continue
    }
    if (!line.startsWith('--')) break
    const split = splitAtTerminator(line)
    if (split.before === '') {
      // The line opens with the terminator: options end, task starts here.
      inline = split.after
      index += 1
      break
    }
    const read = readOption(split.before)
    if (typeof read === 'string') return { kind: 'error', error: read }
    if ('switch' in read) switches.add(read.switch)
    else options.set(read.field, read.value)
    index += 1
    if (split.after !== undefined) {
      inline = split.after
      break
    }
  }
  const rest = lines.slice(index).join('\n')
  const task = (inline === undefined ? rest : inline + '\n' + rest).trim()
  if (task === '') return { kind: 'error', error: 'no task: write the instruction after the options' }
  const preset = options.get('preset')
  const inheritContext = switches.has('inheritContext')
  if (inheritContext && preset !== undefined) {
    return {
      kind: 'error',
      error: '--inherit-context cannot be combined with --preset: a child that inherits this '
        + "conversation also inherits its composition, so it cannot take a preset of its own",
    }
  }
  const label = options.get('label') ?? deriveLabel(task)
  return {
    kind: 'request',
    request: {
      task,
      label,
      ...preset === undefined ? {} : { preset },
      ...inheritContext ? { inheritContext: true } : {},
    },
  }
}

/** The standalone terminator token, wherever it sits on a line. */
const TERMINATOR_TOKEN = /(^|\s)--(?=\s|$)/u

/**
 * Split one line at the terminator token.
 * @param line - a trimmed line that starts with `--`.
 * @returns the text before the token, and the text after it when present.
 */
function splitAtTerminator(line: string): { before: string; after: string | undefined } {
  const match = TERMINATOR_TOKEN.exec(line)
  if (match === null) return { before: line, after: undefined }
  const cut = match.index + (match[1] ?? '').length
  return { before: line.slice(0, cut).trim(), after: line.slice(match.index + match[0].length) }
}

/**
 * Read one option from the text before a terminator.
 * @param text - an option line without the terminator.
 * @returns the field and its value, the switch it names, or the reason the option is unreadable.
 */
function readOption(
  text: string,
): { field: 'preset' | 'label'; value: string } | { switch: 'inheritContext' } | string {
  const split = text.search(/\s/u)
  const flag = split === -1 ? text : text.slice(0, split)
  const value = split === -1 ? '' : text.slice(split).trim()
  const switchField = SWITCHES[flag]
  if (switchField !== undefined) {
    if (value !== '') return flag + ' takes no value'
    return { switch: switchField }
  }
  const field = OPTIONS[flag]
  if (field === undefined) return 'unknown option "' + flag + '"; this command reads --preset, --label, and --inherit-context'
  if (value === '') return flag + ' needs its value on the same line'
  const crowded = SECOND_FLAG.exec(value)
  if (crowded !== null) {
    return 'one option per line: put ' + crowded[0].trim() + ' on its own line'
  }
  return { field, value }
}

/** A second option flag appearing inside an option's value. */
const SECOND_FLAG = /(?:^|\s)(--(?:preset|label|inherit-context))(?=\s|$)/u

/**
 * Derive a catalog label from a task: its first non-blank line, clipped.
 * @param task - the instruction the child receives.
 * @returns a one-line label.
 */
export function deriveLabel(task: string): string {
  const first = task.split(/\r?\n/u).map(line => line.trim()).find(line => line !== '') ?? task
  return first.length <= MAX_LABEL ? first : first.slice(0, MAX_LABEL - 1) + '\u2026'
}
