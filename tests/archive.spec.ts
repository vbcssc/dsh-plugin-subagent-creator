/**
 * Reading a rejected Workspace archive or restore.
 *
 * The distinction matters to the operator: a running child is something they
 * can act on (stop it, then retry), while every other failure is reported as it
 * came because the page has nothing better to say about it.
 */
import { describe, expect, it } from 'vitest'
import { archiveRefusal } from '../src/client/archive.ts'

/** A rejection shaped like the Workspace Client's archive error. */
function rejection(code: string, message: string): unknown {
  return Object.assign(new Error(message), { rpcError: { code, message } })
}

describe('archiveRefusal', () => {
  it('reports a running child as something to stop first', () => {
    expect(archiveRefusal(rejection('workspace/session-active', 'cannot archive session "c": active')))
      .toEqual({ kind: 'running' })
  })

  it('reports an unknown Session verbatim', () => {
    expect(archiveRefusal(rejection('session/not-found', 'cannot archive session "c": no such session')))
      .toEqual({ kind: 'failed', text: 'cannot archive session "c": no such session' })
  })

  it('reports a rejection that is not a Remote failure at all', () => {
    expect(archiveRefusal(new Error('socket closed'))).toEqual({ kind: 'failed', text: 'socket closed' })
  })

  it('reports a non-Error rejection without inventing a message', () => {
    expect(archiveRefusal('boom')).toEqual({ kind: 'failed', text: 'boom' })
  })
})
