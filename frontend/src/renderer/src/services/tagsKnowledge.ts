import { createEmptyTagsKnowledge, parseTagsKnowledgeText, type ParsedTagsKnowledge } from './tagsKnowledgeCore'

export * from './tagsKnowledgeCore'

let cachePromise: Promise<ParsedTagsKnowledge> | null = null

export async function loadTagsKnowledge(): Promise<ParsedTagsKnowledge> {
  if (!cachePromise) {
    cachePromise = import('@renderer/api/setting')
      .then(({ listKnowledge }) => listKnowledge())
      .then((items) => {
        const content = (items || []).find((item) => item?.name === '作品标签')?.content || ''
        return parseTagsKnowledgeText(content)
      })
      .catch(() => createEmptyTagsKnowledge())
  }

  return cachePromise
}

export function resetTagsKnowledgeCache(): void {
  cachePromise = null
}
