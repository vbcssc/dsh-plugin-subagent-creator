/**
 * Dispatch one composed `/agent` line and read what the Host reported.
 *
 * The Host's `commands/execute` returns three distinguishable non-answers
 * around the handler's own result — a refused Remote call, a line nothing
 * matched, and the handler's error — so they are folded into one outcome here
 * and the page never has to know which layer said no.
 */
import type { RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import type { CommandExecution } from '@deepseek-ai/dsh-commands/types'

/** What the page shows after one dispatch: the Host's own sentence either way. */
export type CreatorOutcome =
  | { readonly kind: 'success'; readonly text: string }
  | { readonly kind: 'error'; readonly text: string }

/**
 * Read one Remote result as a page outcome.
 * @param result - whatever `commands/execute` resolved to.
 * @returns the outcome the page reports.
 */
export function commandOutcome(result: RemoteResult<CommandExecution | undefined>): CreatorOutcome {
  if (!result.ok) return { kind: 'error', text: result.error.code + ': ' + result.error.message }
  if (result.value === undefined) return { kind: 'error', text: 'unknown or malformed command' }
  const settled = result.value.result
  return settled.kind === 'error'
    ? { kind: 'error', text: settled.text }
    : { kind: 'success', text: settled.text ?? '' }
}
