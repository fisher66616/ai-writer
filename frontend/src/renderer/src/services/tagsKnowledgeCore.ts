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
      pushUnique(knowledge.categoryOptions, formal)
      pushUnique(knowledge.categoryDisplayOptions, display)
      knowledge.categoryFormalSet.add(formal)
      knowledge.categoryFormalToDisplayMap.set(formal, display)
      const mapped = knowledge.categoryDisplayToFormalMap.get(display) || []
      if (!mapped.includes(formal)) {
        mapped.push(formal)
      }
      knowledge.categoryDisplayToFormalMap.set(display, mapped)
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
  const value = String(name || '').trim()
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
  return { matched: null, ambiguous: false }
}

export function normalizeTagsContent<T extends TagsContentLike>(content: T, knowledge: ParsedTagsKnowledge): T {
  const storyTags = Array.isArray(content.story_tags)
    ? content.story_tags.map((entry) => {
        const rawName = Array.isArray(entry) ? String(entry[0] || '').trim() : ''
        const weight = Array.isArray(entry) ? entry[1] : '中权重'
        const resolved = resolveStoryTagName(rawName, knowledge)
        return [resolved.matched || rawName, weight] as [string, WeightLevel | string]
      })
    : []

  return {
    ...content,
    theme: String(content.theme || '').trim(),
    audience: String(content.audience || '').trim(),
    narrative_person: String(content.narrative_person || '').trim(),
    affection: String(content.affection || '').trim(),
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

export function buildTagsKnowledgeAssistantContext(knowledge: ParsedTagsKnowledge): string {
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
    '### 作品标签写入约束',
    '- 优先只从以上选项中选值。',
    '- 如果你确实需要提出知识库中没有的新主题/新标签，可以先把原始值写入当前卡片字段，但不要声称它已经加入知识库。',
    '- 不要自动扩写或修改全局知识库。',
  ]

  return parts.join('\n')
}
