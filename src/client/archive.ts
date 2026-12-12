/**
 * Reading a Workspace archive refusal.
 *
 * The Host refuses a plain archive while a Session still has running work and
 * reports `workspace/session-active`; that one refusal deserves its own wording
 * because the operator has to stop the work first. Every other failure —
 * unknown Session, lost carrier — is reported verbatim, since the page cannot
 * tell the operator what to do about it.
 *
 * @module dsh-plugin-subagent-creator/client/archive
 */

/** What one archive or restore attempt settled as. */
export type ArchiveOutcome =
  | { readonly kind: 'archived' }
  | { readonly kind: 'restored' }
  /** The Host declined because the Session still has running work. */
  | { readonly kind: 'running' }
  | { readonly kind: 'failed'; readonly text: string }

/** The Workspace snapshot slice this page filters children on. */
export interface ArchiveState {
  /** Complete registry-global archive set. */
  readonly archivedSessionIds: readonly string[]
}

/**
 * Read the Remote failure code off a rejected Workspace command.
 * @param error - whatever the call rejected with.
 * @returns the code, or undefined when this is not a Remote failure.
 */
function remoteCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  if (!('rpcError' in error)) return undefined
  const failure = error.rpcError
  if (typeof failure !== 'object' || failure === null) return undefined
  if (!('code' in failure)) return undefined
  return typeof failure.code === 'string' ? failure.code : undefined
}

/**
 * Turn one rejected archive or restore into something the page can say.
 * @param error - whatever the call rejected with.
 * @returns the running-work refusal, or the failure verbatim.
 */
export function archiveRefusal(error: unknown): ArchiveOutcome {
  if (remoteCode(error) === 'workspace/session-active') return { kind: 'running' }
  return { kind: 'failed', text: error instanceof Error ? error.message : String(error) }
}
