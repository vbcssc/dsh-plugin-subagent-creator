/** The static tab type and its guide card. */
import { describe, expect, it } from 'vitest'
import { IconAgentPresetOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { makeTranslate } from './translate.ts'
import { SUBAGENT_CREATOR_ID, SUBAGENT_CREATOR_KIND, subagentCreatorDefinition } from '../src/client/definition.tsx'
import { zh } from '../src/client/locales.ts'

const definition = subagentCreatorDefinition(makeTranslate(zh))

describe('subagentCreatorDefinition', () => {
  it('declares an extension-band page type named by the package', () => {
    expect(definition.id).toBe(SUBAGENT_CREATOR_ID)
    expect(definition.id).toBe('dsh-plugin-subagent-creator')
    expect(definition.kind).toBe(SUBAGENT_CREATOR_KIND)
    expect(definition.priority).toBeUndefined()
    expect(definition.patterns).toBeUndefined()
    expect(definition.title()).toBe(zh['type.label'])
  })

  it('offers one guide card, after the four built-in pages', () => {
    const [entry] = definition.guide ?? []
    expect(definition.guide).toHaveLength(1)
    expect(entry?.id).toBe('create')
    expect(entry?.order).toBe(50)
    expect(entry?.icon).toBe(IconAgentPresetOutlineRegular)
    expect(entry?.title()).toBe(zh['guide.title'])
    expect(entry?.description()).toBe(zh['guide.description'])
  })
})
