/**
 * The page's class names and stylesheet.
 *
 * A standalone plugin cannot rely on the shell's CSS Modules pipeline, so the
 * sheet travels as text and is injected once by the plugin body. Class names
 * are stable and prefixed: nothing else on the page can collide with them, and
 * a reader inspecting the DOM sees which plugin drew the node.
 */

/** Class names the page applies, keyed by the role each one plays. */
export const css = {
  page: 'dsh-sc-page',
  form: 'dsh-sc-form',
  row: 'dsh-sc-row',
  field: 'dsh-sc-field',
  fieldLabel: 'dsh-sc-field-label',
  select: 'dsh-sc-select',
  input: 'dsh-sc-input',
  textarea: 'dsh-sc-textarea',
  check: 'dsh-sc-check',
  checkbox: 'dsh-sc-checkbox',
  checkText: 'dsh-sc-check-text',
  checkLabel: 'dsh-sc-check-label',
  checkHint: 'dsh-sc-check-hint',
  actions: 'dsh-sc-actions',
  notice: 'dsh-sc-notice',
  noticeError: 'dsh-sc-notice-error',
  section: 'dsh-sc-section',
  sectionHead: 'dsh-sc-section-head',
  sectionTitle: 'dsh-sc-section-title',
  sectionCount: 'dsh-sc-section-count',
  showArchived: 'dsh-sc-show-archived',
  list: 'dsh-sc-list',
  child: 'dsh-sc-child',
  childHead: 'dsh-sc-child-head',
  childLabel: 'dsh-sc-child-label',
  childLabelArchived: 'dsh-sc-child-label-archived',
  childMeta: 'dsh-sc-child-meta',
  childActions: 'dsh-sc-child-actions',
  empty: 'dsh-sc-empty',
  emptyTitle: 'dsh-sc-empty-title',
  emptyHint: 'dsh-sc-empty-hint',
  headerLabel: 'dsh-sc-header-label',
} as const

/** The stylesheet text; every color, radius, and border comes from shell tokens. */
export const STYLE_TEXT = `
.dsh-sc-page {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 0;
  min-height: 0;
  height: 100%;
  color: var(--dsw-alias-label-primary);
  font-size: var(--dsh-content-font-size-secondary, 13px);
  line-height: 1.5;
}
.dsh-sc-form {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  background: var(--dsw-alias-bg-layer-1);
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}
.dsh-sc-row {
  display: flex;
  gap: 8px;
  align-items: flex-end;
}
.dsh-sc-field {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.dsh-sc-field-label {
  overflow: hidden;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-sc-select,
.dsh-sc-input {
  box-sizing: border-box;
  width: 100%;
  height: 30px;
  padding: 0 8px;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  background: var(--dsw-alias-bg-base);
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
}
.dsh-sc-textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 120px;
  max-height: 40vh;
  padding: 8px;
  resize: vertical;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  background: var(--dsw-alias-bg-base);
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
}
.dsh-sc-select:focus-visible,
.dsh-sc-input:focus-visible,
.dsh-sc-textarea:focus-visible {
  outline: none;
  border-color: var(--dsw-focus-ring-color);
  box-shadow: 0 0 0 1px var(--dsw-focus-ring-color);
}
/* The inherit switch spans the form: its hint is a sentence, and pairing it
   with a field would squeeze both into one row. */
.dsh-sc-check {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  cursor: pointer;
}
.dsh-sc-checkbox {
  flex: none;
  margin: 2px 0 0;
  accent-color: var(--dsw-alias-label-primary);
}
.dsh-sc-check-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dsh-sc-check-label {
  color: var(--dsw-alias-label-primary);
}
.dsh-sc-check-hint {
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 1.4;
}
.dsh-sc-select:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}
.dsh-sc-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
}
/* The notice gets its own line: a Host sentence naming a child and its id is
   longer than the button beside it is wide, and sharing the row wrapped it into
   a column of one or two words. */
.dsh-sc-notice {
  flex: 1 1 100%;
  order: -1;
  min-width: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.dsh-sc-notice:empty {
  display: none;
}
.dsh-sc-notice-error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sc-section {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
}
.dsh-sc-section-head {
  display: flex;
  flex: none;
  gap: 8px;
  align-items: center;
  padding: 10px 12px 4px;
}
.dsh-sc-section-title {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--dsw-alias-label-secondary);
  font-weight: 500;
}
.dsh-sc-section-count {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
}
.dsh-sc-list {
  flex: 1 1 auto;
  min-height: 0;
  margin: 0;
  padding: 0 8px 12px;
  overflow: auto;
  list-style: none;
}
.dsh-sc-child {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 4px 0;
  padding: 8px 10px;
  background: var(--dsw-alias-bg-base);
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
}
.dsh-sc-child-head {
  display: flex;
  gap: 8px;
  align-items: center;
}
.dsh-sc-child-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-sc-child-label-archived {
  color: var(--dsw-alias-label-tertiary);
  font-weight: 400;
  text-decoration: line-through;
}
.dsh-sc-show-archived {
  display: flex;
  flex: none;
  gap: 4px;
  align-items: center;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  cursor: pointer;
}
.dsh-sc-child-meta {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
}
.dsh-sc-child-actions {
  display: flex;
  flex: none;
  gap: 2px;
  align-items: center;
}
/* Empty sits under its heading, not in the middle of the pane: it is the
   section's first line, and a centered block in a tall pane reads as a broken
   layout rather than as "nothing here yet". */
.dsh-sc-empty {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 16px 24px;
  text-align: center;
  border: 1px dashed var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  margin: 4px 8px 0;
}
.dsh-sc-empty-title {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-weight: 500;
}
.dsh-sc-empty-hint {
  max-width: 320px;
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
}
/* The header entry names itself while there is room; the icon carries it after. */
.dsh-sc-header-label {
  max-width: 8em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 900px) {
  .dsh-sc-header-label {
    display: none;
  }
  .dsh-sc-row {
    flex-wrap: wrap;
  }
}
@media (hover: hover) {
  .dsh-sc-child:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
`

/** Id of the injected element, so a reload reuses one sheet per document. */
const STYLE_ID = 'dsh-plugin-subagent-creator-styles'

/**
 * Inject the page stylesheet, once per document.
 * @returns the disposer that removes the sheet this call created.
 */
export function injectStyles(): () => void {
  if (document.getElementById(STYLE_ID) !== null) return () => {}
  const element = document.createElement('style')
  element.id = STYLE_ID
  element.textContent = STYLE_TEXT
  document.head.appendChild(element)
  return () => { element.remove() }
}
