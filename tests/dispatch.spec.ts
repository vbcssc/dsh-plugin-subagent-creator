/** Reading one Remote answer as a page outcome. */
import { describe, expect, it } from 'vitest'
import type { RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import type { CommandExecution } from '@deepseek-ai/dsh-commands/types'
import { commandOutcome } from '../src/client/dispatch.ts'

/**
 * One Remote answer carrying a command result.
 * @param result - the handler's own result.
 * @returns the Remote result.
 */
function executed(result: { kind: 'success'; text?: string } | { kind: 'error'; text: string }): RemoteResult<CommandExecution | undefined> {
  return { ok: true, value: { commandId: 'c-1', result } } as unknown as RemoteResult<CommandExecution | undefined>
}

describe('commandOutcome', () => {
  it('reports the Host sentence on success', () => {
    expect(commandOutcome(executed({ kind: 'success', text: 'Started subagent "x" (spawn, child-1).' })))
      .toEqual({ kind: 'success', text: 'Started subagent "x" (spawn, child-1).' })
  })

  it('reports an empty success as an empty line rather than undefined', () => {
    expect(commandOutcome(executed({ kind: 'success' }))).toEqual({ kind: 'success', text: '' })
  })

  it('reports the handler refusal', () => {
    expect(commandOutcome(executed({ kind: 'error', text: 'no task: write the instruction after the options' })))
      .toEqual({ kind: 'error', text: 'no task: write the instruction after the options' })
  })

  it('names the transport failure', () => {
    expect(commandOutcome({ ok: false, error: { code: 'UNAVAILABLE', message: 'no connection' } } as RemoteResult<undefined>))
      .toEqual({ kind: 'error', text: 'UNAVAILABLE: no connection' })
  })

  it('says a line no command matched is unknown', () => {
    expect(commandOutcome({ ok: true, value: undefined } as RemoteResult<undefined>))
      .toEqual({ kind: 'error', text: 'unknown or malformed command' })
  })
})
