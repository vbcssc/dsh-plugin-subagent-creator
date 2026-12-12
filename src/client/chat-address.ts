/**
 * The Sidebar resource address of one child Conversation.
 *
 * A standalone plugin cannot call the subagent package's own address builder,
 * so the canonical form is composed here: the built-in `subagentchat` resource
 * type owns the prefix and the three query facts, and the product's type
 * registration refuses any address this module cannot produce.
 */

/** Resource-address prefix the `subagentchat` tab type claims. */
export const SUBAGENT_CHAT_ADDRESS = 'dsh-resource://subagentchat/session/'

/** Modes a direct child's resource address can carry. */
export type ChatMode = 'one-shot' | 'continuable' | 'unknown'

/**
 * Compose one chat resource address.
 * @param parentSessionId - the Session that owns the child.
 * @param childSessionId - the child Session to show.
 * @param mode - the child's lifecycle mode, which routing needs after a reload.
 * @returns the canonical address.
 */
export function chatAddress(parentSessionId: string, childSessionId: string, mode: ChatMode): string {
  const query = new URLSearchParams({ parent: parentSessionId, mode })
  return `${SUBAGENT_CHAT_ADDRESS}${encodeURIComponent(childSessionId)}?${query}`
}
