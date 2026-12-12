/** The child Conversation address the page opens. */
import { describe, expect, it } from 'vitest'
import { chatAddress, SUBAGENT_CHAT_ADDRESS } from '../src/client/chat-address.ts'

describe('chatAddress', () => {
  it('names the child and carries the parent and mode as query facts', () => {
    expect(chatAddress('parent-1', 'child-2', 'continuable'))
      .toBe(SUBAGENT_CHAT_ADDRESS + 'child-2?parent=parent-1&mode=continuable')
  })

  it('escapes an id that would otherwise break the path or the query', () => {
    const address = chatAddress('parent/1', 'child 2?x', 'one-shot')
    expect(address.startsWith(SUBAGENT_CHAT_ADDRESS)).toBe(true)
    expect(address).toContain('child%202%3Fx')
    expect(new URLSearchParams(address.slice(SUBAGENT_CHAT_ADDRESS.length).split('?')[1]).get('parent')).toBe('parent/1')
  })

  it('uses the product prefix', () => {
    expect(SUBAGENT_CHAT_ADDRESS).toBe('dsh-resource://subagentchat/session/')
  })
})
