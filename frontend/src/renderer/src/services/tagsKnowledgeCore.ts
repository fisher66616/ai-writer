export type WeightLevel = '低权重' | '中权重' | '高权重'

export interface TagsContentLike {
  theme?: string
  audience?: string
  narrative_person?: string
  story_tags?: Array<[string, WeightLevel | string]>
  affection?: string
}

export interface ThemeOptionNode {
  value: string
  label: string
  children?: ThemeOptionNode[]
}

export interface StoryTagMatch {
  matched: string | null
  ambiguous: boolean
}

export interface FormalStoryTagEntry {
  formalName: string
  displayName: string
  weight: WeightLevel
}

export interface CustomStoryTagEntry {
  name: string
  normalizedName: string
  weight: WeightLevel
}

export interface SplitStoryTagsResult {
  formalStoryTags: FormalStoryTagEntry[]
  customStoryTags: CustomStoryTagEntry[]
}

export interface ParsedTagsKnowledge {
  themeOptions: ThemeOptionNode[]
  themePathSet: Set<string>
  audienceOptions: string[]
  personOptions: string[]
  affectionOptions: string[]
  categoryOptions: string[]
  categoryDisplayOptions: string[]
  categoryFormalSet: Set<string>
  categoryDisplayToFormalMap: Map<string, string[]>
  categoryNormalizedDisplaySet: Set<string>
  categoryNormalizedDisplayToFormalMap: Map<string, string[]>
  categoryFormalToDisplayMap: Map<string, string>
}

export interface TagsFallbackInfo {
  theme: string | null
  audience: string | null
  narrativePerson: string | null
  affection: string | null
  storyTags: Array<{ name: string; weight: string }>
}

const DEFAULT_AUDIENCE_OPTIONS = ['通用', '男生', '女生']
const DEFAULT_PERSON_OPTIONS = ['第一人称', '第三人称']

export function stripTagAnnotation(label: string): string {
  return String(label || '')
    .replace(/\s*[\uFF08(][^\uFF08\uFF09()]*[\uFF09)]\s*$/, '')
    .trim()
}

export function sanitizeStoryTagName(label: string): string {
  return String(label || '')
    .replace(/[\s\u3000]+/g, ' ')
    .trim()
}

export function normalizeStoryTagDisplayName(label: string): string {
  return sanitizeStoryTagName(stripTagAnnotation(label))
}

function normalizeStoryTagWeight(weight: WeightLevel | string | undefined): WeightLevel {
  const value = String(weight || '').trim()
  if (value === '低权重' || value === '中权重' || value === '高权重') {
    return value
  }
  return '中权重'
}

export function createEmptyTagsKnowledge(): ParsedTagsKnowledge {
  return {
    themeOptions: [],
    themePathSet: new Set<string>(),
    audienceOptions: [...DEFAULT_AUDIENCE_OPTIONS],
    personOptions: [...DEFAULT_PERSON_OPTIONS],
    affectionOptions: [],
    categoryOptions: [],
    categoryDisplayOptions: [],
    categoryFormalSet: new Set<string>(),
    categoryDisplayToFormalMap: new Map<string, string[]>(),
    categoryNormalizedDisplaySet: new Set<string>(),
    categoryNormalizedDisplayToFormalMap: new Map<string, string[]>(),
    categoryFormalToDisplayMap: new Map<string, string>(),
  }
}

function pushUnique(target: string[], value: string): void {
  if (value && !target.includes(value)) {
    target.push(value)
  }
}

export function parseTagsKnowledgeText(text: string): ParsedTagsKnowledge {
  const knowledge = createEmptyTagsKnowledge()
  const rawLines = String(text || '').split(/\r?\n/)
  const lines: string[] = []

  for (const rawLine of rawLines) {
    const line = rawLine.replace(/\t/g, '    ')
    if (!line.trim() || line.trim() === '```') {
      continue
    }
    lines.push(line)
  }

  type Section = 'none' | 'theme' | 'audience' | 'person' | 'category' | 'affection'
  let section: Section = 'none'
  const themes: Record<string, string[]> = {}
  let currentTheme: string | null = null

  for (const raw of lines) {
    const match = raw.match(/^(\s*)-\s*(.+)$/)
    if (!match) {
      continue
    }

    const indent = match[1].length
    const content = match[2].trim()

    if (indent <= 2) {
      if (content.startsWith('主题标签')) {
        section = 'theme'
        currentTheme = null
        continue
      }
      if (content.startsWith('目标群体')) {
        section = 'audience'
        continue
      }
      if (content.startsWith('写作人称')) {
        section = 'person'
        continue
      }
      if (content.startsWith('类别标签')) {
        section = 'category'
        continue
      }
      if (content.startsWith('情感关系')) {
        section = 'affection'
        continue
      }
    }

    if (section === 'theme') {
      const ROOT_INDENT_MAX = 6
      if (indent <= ROOT_INDENT_MAX || !currentTheme) {
        const name = stripTagAnnotation(content)
        if (!themes[name]) {
          themes[name] = []
        }
        currentTheme = name
      } else {
        const child = stripTagAnnotation(content)
        if (currentTheme) {
          pushUnique(themes[currentTheme], child)
        }
      }
      continue
    }

    if (section === 'audience') {
      pushUnique(knowledge.audienceOptions, stripTagAnnotation(content))
      continue
    }

    if (section === 'person') {
      pushUnique(knowledge.personOptions, stripTagAnnotation(content))
      continue
    }

    if (section === 'affection') {
      pushUnique(knowledge.affectionOptions, stripTagAnnotation(content))
      continue
    }

    if (section === 'category') {
      const formal = content.trim()
      const display = stripTagAnnotation(formal)
      const normalizedDisplay = normalizeStoryTagDisplayName(formal)
      pushUnique(knowledge.categoryOptions, formal)
      pushUnique(knowledge.categoryDisplayOptions, display)
      knowledge.categoryFormalSet.add(formal)
      knowledge.categoryFormalToDisplayMap.set(formal, display)
      const mapped = knowledge.categoryDisplayToFormalMap.get(display) || []
      if (!mapped.includes(formal)) {
        mapped.push(formal)
      }
      knowledge.categoryDisplayToFormalMap.set(display, mapped)
      if (normalizedDisplay) {
        knowledge.categoryNormalizedDisplaySet.add(normalizedDisplay)
        const normalizedMapped = knowledge.categoryNormalizedDisplayToFormalMap.get(normalizedDisplay) || []
        if (!normalizedMapped.includes(formal)) {
          normalizedMapped.push(formal)
        }
        knowledge.categoryNormalizedDisplayToFormalMap.set(normalizedDisplay, normalizedMapped)
      }
    }
  }

  knowledge.themeOptions = Object.keys(themes).map((root) => {
    const children = (themes[root] || []).map((child) => {
      knowledge.themePathSet.add(`${root}-${child}`)
      return { value: child, label: child }
    })
    if (!children.length) {
      knowledge.themePathSet.add(root)
    }
    return { value: root, label: root, children }
  })

  return knowledge
}

export function resolveThemePath(theme: string, knowledge: ParsedTagsKnowledge): string[] | null {
  const value = String(theme || '').trim()
  if (!value) {
    return []
  }
  if (!knowledge.themePathSet.has(value)) {
    return null
  }
  return value.split('-')
}

export function resolveStoryTagName(name: string, knowledge: ParsedTagsKnowledge): StoryTagMatch {
  const value = sanitizeStoryTagName(name)
  if (!value) {
    return { matched: null, ambiguous: false }
  }

  if (knowledge.categoryFormalSet.has(value)) {
    return { matched: value, ambiguous: false }
  }

  const display = stripTagAnnotation(value)
  const mapped = knowledge.categoryDisplayToFormalMap.get(display) || []
  if (mapped.length === 1) {
    return { matched: mapped[0], ambiguous: false }
  }
  if (mapped.length > 1) {
    return { matched: null, ambiguous: true }
  }
  const normalizedDisplay = normalizeStoryTagDisplayName(value)
  const normalizedMapped = knowledge.categoryNormalizedDisplayToFormalMap.get(normalizedDisplay) || []
  if (normalizedMapped.length === 1) {
    return { matched: normalizedMapped[0], ambiguous: false }
  }
  if (normalizedMapped.length > 1) {
    return { matched: null, ambiguous: true }
  }
  return { matched: null, ambiguous: false }
}

export function splitStoryTags(content: TagsContentLike, knowledge: ParsedTagsKnowledge): SplitStoryTagsResult {
  const formalMap = new Map<string, FormalStoryTagEntry>()
  const customMap = new Map<string, CustomStoryTagEntry>()

  const storyTags = Array.isArray(content.story_tags) ? content.story_tags : []

  for (const entry of storyTags) {
    if (!Array.isArray(entry)) continue

    const rawName = sanitizeStoryTagName(entry[0])
    if (!rawName) continue

    const weight = normalizeStoryTagWeight(entry[1])
    const resolved = resolveStoryTagName(rawName, knowledge)

    if (resolved.matched) {
      const formalName = resolved.matched
      formalMap.set(formalName, {
        formalName,
        displayName: knowledge.categoryFormalToDisplayMap.get(formalName) || stripTagAnnotation(formalName),
        weight,
      })
      continue
    }

    const normalizedName = normalizeStoryTagDisplayName(rawName)
    if (!normalizedName) continue

    const collidedFormal = knowledge.categoryNormalizedDisplayToFormalMap.get(normalizedName)?.[0]
    if (collidedFormal) {
      formalMap.set(collidedFormal, {
        formalName: collidedFormal,
        displayName: knowledge.categoryFormalToDisplayMap.get(collidedFormal) || stripTagAnnotation(collidedFormal),
        weight,
      })
      continue
    }

    customMap.set(normalizedName, {
      name: rawName,
      normalizedName,
      weight,
    })
  }

  return {
    formalStoryTags: Array.from(formalMap.values()),
    customStoryTags: Array.from(customMap.values()),
  }
}

export function normalizeTagsContent<T extends TagsContentLike>(content: T, knowledge: ParsedTagsKnowledge): T {
  const split = splitStoryTags(content, knowledge)
  const storyTags: Array<[string, WeightLevel]> = [
    ...split.formalStoryTags.map((tag) => [tag.formalName, tag.weight] as [string, WeightLevel]),
    ...split.customStoryTags.map((tag) => [tag.name, tag.weight] as [string, WeightLevel]),
  ]

  return {
    ...content,
    theme: sanitizeStoryTagName(String(content.theme || '')),
    audience: sanitizeStoryTagName(String(content.audience || '')),
    narrative_person: sanitizeStoryTagName(String(content.narrative_person || '')),
    affection: sanitizeStoryTagName(String(content.affection || '')),
    story_tags: storyTags,
  }
}

export function collectTagsFallbackInfo(content: TagsContentLike, knowledge: ParsedTagsKnowledge): TagsFallbackInfo {
  const theme = String(content.theme || '').trim()
  const audience = String(content.audience || '').trim()
  const narrativePerson = String(content.narrative_person || '').trim()
  const affection = String(content.affection || '').trim()

  const unmatchedStoryTags = Array.isArray(content.story_tags)
    ? content.story_tags
        .map((entry) => {
          if (!Array.isArray(entry)) {
            return null
          }
          const name = String(entry[0] || '').trim()
          const weight = String(entry[1] || '').trim()
          const resolved = resolveStoryTagName(name, knowledge)
          if (!name || resolved.matched) {
            return null
          }
          return { name, weight }
        })
        .filter((item): item is { name: string; weight: string } => Boolean(item))
    : []

  return {
    theme: theme && !knowledge.themePathSet.has(theme) ? theme : null,
    audience: audience && !knowledge.audienceOptions.includes(audience) ? audience : null,
    narrativePerson: narrativePerson && !knowledge.personOptions.includes(narrativePerson) ? narrativePerson : null,
    affection: affection && !knowledge.affectionOptions.includes(affection) ? affection : null,
    storyTags: unmatchedStoryTags,
  }
}

export function buildTagsKnowledgeAssistantContext(
  knowledge: ParsedTagsKnowledge,
  currentContent?: TagsContentLike | null,
): string {
  const themeLines = knowledge.themeOptions.flatMap((theme) => {
    if (!theme.children?.length) {
      return [`- ${theme.value}`]
    }
    return theme.children.map((child) => `- ${theme.value}-${child.value}`)
  })

  const categoryLines = knowledge.categoryOptions.map((formal) => {
    const display = knowledge.categoryFormalToDisplayMap.get(formal) || stripTagAnnotation(formal)
    return `- ${display} | 正式写入值：${formal}`
  })
  const customTagLines = splitStoryTags(currentContent || {}, knowledge).customStoryTags.map((tag) => {
    return `- ${tag.name} | 当前权重：${tag.weight}`
  })

  const parts = [
    '## 作品标签合法选项',
    '### 主题标签（只从以下完整路径中选择）',
    themeLines.length ? themeLines.join('\n') : '- 暂无主题标签',
    '',
    '### 目标读者（只从以下选值中选择）',
    (knowledge.audienceOptions.length ? knowledge.audienceOptions : DEFAULT_AUDIENCE_OPTIONS).map((item) => `- ${item}`).join('\n'),
    '',
    '### 写作人称（只从以下选值中选择）',
    (knowledge.personOptions.length ? knowledge.personOptions : DEFAULT_PERSON_OPTIONS).map((item) => `- ${item}`).join('\n'),
    '',
    '### 情感关系（只从以下选值中选择）',
    knowledge.affectionOptions.length ? knowledge.affectionOptions.map((item) => `- ${item}`).join('\n') : '- 暂无情感关系',
    '',
    '### 类别标签（优先使用“正式写入值”；如果只写显示名，系统会在可唯一映射时自动规范化）',
    categoryLines.length ? categoryLines.join('\n') : '- 暂无类别标签',
    '',
    '### 当前卡已有自定义类别标签（仅属于当前卡，不属于全局知识库）',
    customTagLines.length ? customTagLines.join('\n') : '- 暂无自定义类别标签',
    '',
    '### 作品标签写入约束',
    '- 优先只从以上选项中选值。',
    '- 如果当前卡已经有自定义类别标签，优先复用这些标签，不要把它们当作全局知识库正式标签。',
    '- 如果你确实需要提出知识库中没有的新主题/新标签，可以先把原始值写入当前卡片字段，但不要声称它已经加入知识库。',
    '- 不要自动扩写或修改全局知识库。',
  ]

  return parts.join('\n')
}
