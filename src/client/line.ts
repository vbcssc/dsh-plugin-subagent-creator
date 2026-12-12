/**
 * The line the creator page dispatches to the Host's `/agent` command.
 *
 * The page and a person typing in the composer produce the same line, so the
 * grammar lives in one place on the Host side (`src/agent-line.ts`) and this
 * module only writes a line that grammar accepts: one option per line, then the
 * `--` terminator, then the task. The terminator means a task may itself start
 * with `--` and nothing in the task text can be mistaken for an option.
 */

/** What the page collected from the form. */
export interface CreatorRequest {
  /** Instruction handed to the child as its user message. */
  readonly task: string
  /** Preset the child composes with; absent to inherit this session's composition. */
  readonly preset?: string
  /** Catalog label for the child; absent to derive one from the task. */
  readonly label?: string
  /** Whether the child is seeded with this conversation's completed turns. */
  readonly inheritContext?: boolean
}

/** Ends the option block so the task is read as a task whatever it starts with. */
const TERMINATOR = '--'

/**
 * Collapse one field's value onto the single line an option occupies.
 * @param value - the raw field text.
 * @returns the value with every line break turned into a space.
 */
function oneLine(value: string): string {
  return value.replace(/[\r\n]+/gu, ' ').trim()
}

/**
 * Compose the `/agent` line for one request.
 * @param request - task and the options the form supplied.
 * @returns the line to dispatch, unchanged in its task text.
 */
export function composeAgentLine(request: CreatorRequest): string {
  const lines = ['/agent']
  const preset = request.preset === undefined ? '' : oneLine(request.preset)
  if (preset !== '') lines.push('--preset ' + preset)
  const label = request.label === undefined ? '' : oneLine(request.label)
  if (label !== '') lines.push('--label ' + label)
  if (request.inheritContext === true) lines.push('--inherit-context')
  lines.push(TERMINATOR, request.task)
  return lines.join('\n')
}
