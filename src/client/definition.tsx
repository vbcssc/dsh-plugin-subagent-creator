/** Static tab type and guide declaration of the subagent creator page. */
import type { TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import { IconAgentPresetOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SidebarRightTabDefinition } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from './locales.ts'

/** Subagent creator tab kind. */
export const SUBAGENT_CREATOR_KIND = 'subagent-creator'

/** The package name: the tab type id, the keyed Slot dispatch key, and the module identity. */
export const SUBAGENT_CREATOR_ID = 'dsh-plugin-subagent-creator'

/**
 * Declare the tab type: its name and the guide card that opens it.
 *
 * The band is left at its default, `extension`: this type ships outside the
 * product, so it declares nothing and outranks no viewer it did not replace.
 * @param t - the page's dictionary.
 * @returns the stage-one registration.
 */
export function subagentCreatorDefinition(t: TranslateNS<'subagentCreator'>): SidebarRightTabDefinition {
  return {
    id: SUBAGENT_CREATOR_ID,
    kind: SUBAGENT_CREATOR_KIND,
    title: () => t('type.label'),
    guide: [{
      id: 'create',
      order: 50,
      title: () => t('guide.title'),
      description: () => t('guide.description'),
      icon: IconAgentPresetOutlineRegular,
    }],
  }
}
