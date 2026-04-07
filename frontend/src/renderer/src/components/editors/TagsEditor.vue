<template>
  <div class="tags-editor">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>作品标签设定</span>
          <div>
            <el-button type="primary" @click="handleRandomize">一键随机灵感</el-button>
            <el-button type="success" :loading="isSaving" @click="saveTags">保存更改</el-button>
          </div>
        </div>
      </template>
      <div class="tag-selection-container">
        <el-scrollbar>
          <div class="category-block">
            <div class="category-header">
              <h3>主题标签</h3>
              <el-button @click="randomizeTheme" type="primary" plain size="small">随机灵感</el-button>
            </div>
            <el-cascader
              :model-value="themeArray"
              @change="handleThemeChange"
              :options="themeOptions"
              placeholder="请选择小说主题"
              style="width: 100%"
            />
            <div v-if="fallbackInfo.theme" class="unmatched-block">
              <span class="unmatched-label">未匹配主题</span>
              <el-tag type="warning" effect="plain">{{ fallbackInfo.theme }}</el-tag>
            </div>
          </div>

          <div class="category-block">
            <div class="category-header">
              <h3>目标读者</h3>
              <el-button @click="randomizeAudience" type="primary" plain size="small">随机灵感</el-button>
            </div>
            <el-radio-group v-model="localData.audience">
              <el-radio v-for="opt in audienceOptions" :key="opt" :value="opt" border>{{ opt }}</el-radio>
            </el-radio-group>
            <div v-if="fallbackInfo.audience" class="unmatched-block">
              <span class="unmatched-label">未匹配目标读者</span>
              <el-tag type="warning" effect="plain">{{ fallbackInfo.audience }}</el-tag>
            </div>
          </div>

          <div class="category-block">
            <div class="category-header">
              <h3>写作人称</h3>
              <el-button @click="randomizePerson" type="primary" plain size="small">随机灵感</el-button>
            </div>
            <el-radio-group v-model="localData.narrative_person">
              <el-radio v-for="opt in personOptions" :key="opt" :value="opt" border>{{ opt }}</el-radio>
            </el-radio-group>
            <div v-if="fallbackInfo.narrativePerson" class="unmatched-block">
              <span class="unmatched-label">未匹配写作人称</span>
              <el-tag type="warning" effect="plain">{{ fallbackInfo.narrativePerson }}</el-tag>
            </div>
          </div>

          <div class="category-block">
            <div class="category-header">
              <h3>类别标签 (建议选择 3-5 个)</h3>
              <el-button @click="randomizeStoryTags" type="primary" plain size="small">随机灵感</el-button>
            </div>
            <div class="story-tags-grid">
              <div v-for="full in categoryOptions" :key="full" class="story-tag-item">
                <el-checkbox
                  :model-value="isStoryTagSelected(full)"
                  @change="(checked) => handleStoryTagChange(checked, full)"
                >
                  {{ stripAnnotation(full) }}
                </el-checkbox>
                <el-select
                  v-if="isStoryTagSelected(full)"
                  :model-value="getStoryTagWeight(full)"
                  @change="(weight) => updateStoryTagWeight(full, weight as WeightLevel)"
                  size="small"
                  class="weight-input"
                  placeholder="权重"
                >
                  <el-option v-for="w in WEIGHT_LEVELS" :key="w" :label="w" :value="w" />
                </el-select>
              </div>
            </div>
          </div>

          <div class="category-block">
            <div class="category-header">
              <h3>自定义类别标签</h3>
            </div>
            <div class="custom-tag-input-row">
              <el-input
                v-model="customStoryTagInput"
                placeholder="输入当前卡片专用的类别标签"
                @keyup.enter="addCustomStoryTag"
              />
              <el-button type="primary" plain @click="addCustomStoryTag">添加</el-button>
            </div>
            <div v-if="customStoryTags.length" class="custom-story-tags-list">
              <div v-for="tag in customStoryTags" :key="tag.normalizedName" class="custom-story-tag-item">
                <el-tag effect="plain" type="info" class="custom-story-tag-name">{{ tag.name }}</el-tag>
                <el-select
                  :model-value="tag.weight"
                  @change="(weight) => updateCustomStoryTagWeight(tag.normalizedName, weight as WeightLevel)"
                  size="small"
                  class="weight-input"
                  placeholder="权重"
                >
                  <el-option v-for="w in WEIGHT_LEVELS" :key="w" :label="w" :value="w" />
                </el-select>
                <el-button type="danger" text @click="removeCustomStoryTag(tag.normalizedName)">删除</el-button>
              </div>
            </div>
            <div v-else class="custom-story-tags-empty">当前卡片还没有自定义类别标签</div>
          </div>

          <div class="category-block">
            <div class="category-header">
              <h3>情感关系</h3>
              <el-button @click="randomizeRelationship" type="primary" plain size="small">随机灵感</el-button>
            </div>
            <el-radio-group v-model="localData.affection">
              <el-radio v-for="tag in relationshipOptions" :key="tag" :value="tag" border>{{ tag }}</el-radio>
            </el-radio-group>
            <div v-if="fallbackInfo.affection" class="unmatched-block">
              <span class="unmatched-label">未匹配情感关系</span>
              <el-tag type="warning" effect="plain">{{ fallbackInfo.affection }}</el-tag>
            </div>
          </div>
        </el-scrollbar>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, watch, computed } from 'vue'
import { ElCard, ElButton } from 'element-plus'
import type { components } from '@renderer/types/generated'
import { useCardStore } from '@renderer/stores/useCardStore'
import { ElMessage } from 'element-plus'
// 引入原子组件
import { 
  ElCheckbox,
  ElRadio,
  ElRadioGroup,
  ElCascader,
  ElInput,
  ElScrollbar,
  ElSelect,
  ElOption,
  ElTag
} from 'element-plus'
import { onMounted } from 'vue'
import {
  collectTagsFallbackInfo,
  createEmptyTagsKnowledge,
  loadTagsKnowledge,
  normalizeStoryTagDisplayName,
  normalizeTagsContent,
  resolveStoryTagName,
  resolveThemePath,
  sanitizeStoryTagName,
  splitStoryTags,
  stripTagAnnotation as stripAnnotation,
  type ParsedTagsKnowledge,
} from '@renderer/services/tagsKnowledge'
// Define types from generated schemas
type CardRead = components['schemas']['CardRead']
type Tags = components['schemas']['Tags']
type WeightLevel = '低权重' | '中权重' | '高权重'
// 权重档位常量，统一来源
const WEIGHT_LEVELS: WeightLevel[] = ['低权重', '中权重', '高权重']
const DEFAULT_WEIGHT: WeightLevel = '中权重'

const props = defineProps<{
  card: CardRead
}>()

const cardStore = useCardStore()
const isSaving = ref(false)
const tagsKnowledge = ref<ParsedTagsKnowledge | null>(null)

// 本地可编辑数据
const localData = reactive<Tags>({
  theme: '',
  audience: '通用' as any,
  narrative_person: '第三人称' as any,
  story_tags: [],
  affection: ''
})
// 选项数据（运行时从知识库解析填充）
const themeOptions = ref<any[]>([])
const categoryOptions = ref<string[]>([])
const relationshipOptions = ref<string[]>([])
const audienceOptions = ref<string[]>([])
const personOptions = ref<string[]>([])
const customStoryTagInput = ref('')

function resetLocalData(content?: Partial<Tags>) {
  const normalized = normalizeTagsContent((content || {}) as Tags, tagsKnowledge.value || createEmptyTagsKnowledge())
  localData.theme = normalized.theme || ''
  localData.audience = (normalized.audience || '通用') as any
  localData.narrative_person = (normalized.narrative_person || '第三人称') as any
  localData.story_tags = Array.isArray(normalized.story_tags) ? normalized.story_tags as any : []
  localData.affection = normalized.affection || ''
}

watch(
  [() => props.card, tagsKnowledge],
  ([newCard]) => {
    if (newCard && newCard.content && typeof newCard.content === 'object') {
      resetLocalData(newCard.content as unknown as Partial<Tags>)
      return
    }
    resetLocalData()
  },
  { deep: true, immediate: true }
)

// 随机化入口
const handleRandomize = () => {
  randomizeAll()
}

// 保存
const saveTags = async () => {
  isSaving.value = true
  try {
    const normalized = normalizeTagsContent(localData as Tags, tagsKnowledge.value || createEmptyTagsKnowledge())
    await cardStore.modifyCard(props.card.id, { content: normalized });
    resetLocalData(normalized)
    ElMessage.success('已保存标签设置')
  } catch (error) {
    // 错误消息已在 store 处理
  } finally {
    isSaving.value = false
  }
}

// 主题联动
const themeArray = computed(() => {
  const knowledge = tagsKnowledge.value
  if (!knowledge) {
    return localData.theme ? localData.theme.split('-') : []
  }
  return resolveThemePath(localData.theme, knowledge) || []
})

function handleThemeChange(value: any) {
  if (Array.isArray(value)) {
    localData.theme = (value as string[]).join('-')
  }
}

// 类别标签逻辑
const storyTagBuckets = computed(() => splitStoryTags(localData as Tags, tagsKnowledge.value || createEmptyTagsKnowledge()))
const formalStoryTags = computed(() => storyTagBuckets.value.formalStoryTags)
const customStoryTags = computed(() => storyTagBuckets.value.customStoryTags)

function isStoryTagSelected(tagName: string) {
  return formalStoryTags.value.some((tag) => tag.formalName === tagName)
}

function getStoryTagWeight(tagName: string): WeightLevel {
  return formalStoryTags.value.find((tag) => tag.formalName === tagName)?.weight || DEFAULT_WEIGHT
}

function handleStoryTagChange(checked: any, tagName: string) {
  const knowledge = tagsKnowledge.value || createEmptyTagsKnowledge()
  const index = localData.story_tags.findIndex(([name]) => resolveStoryTagName(name, knowledge).matched === tagName)
  if (checked as boolean) {
    if (index === -1) {
      localData.story_tags.push([tagName, DEFAULT_WEIGHT as any])
    }
  } else {
    localData.story_tags = localData.story_tags.filter(([name]) => resolveStoryTagName(name, knowledge).matched !== tagName) as any
  }
}

function updateStoryTagWeight(tagName: string, weight: WeightLevel | undefined) {
  if (typeof weight !== 'string') return
  const knowledge = tagsKnowledge.value || createEmptyTagsKnowledge()
  localData.story_tags = localData.story_tags.map((entry) => {
    if (!Array.isArray(entry)) return entry
    const [name] = entry
    if (resolveStoryTagName(name, knowledge).matched === tagName) {
      return [tagName, weight] as [string, WeightLevel]
    }
    return entry
  }) as any
}

function addCustomStoryTag() {
  const knowledge = tagsKnowledge.value || createEmptyTagsKnowledge()
  const rawName = sanitizeStoryTagName(customStoryTagInput.value)
  const normalizedName = normalizeStoryTagDisplayName(rawName)
  if (!rawName || !normalizedName) return

  const resolved = resolveStoryTagName(rawName, knowledge)
  if (resolved.matched || knowledge.categoryNormalizedDisplaySet.has(normalizedName)) {
    ElMessage.warning('该标签已存在于正式类别标签中，请直接在上方正式标签区选择')
    return
  }

  if (customStoryTags.value.some((tag) => tag.normalizedName === normalizedName)) {
    ElMessage.warning('该自定义类别标签已存在')
    return
  }

  localData.story_tags.push([rawName, DEFAULT_WEIGHT as any])
  customStoryTagInput.value = ''
}

function updateCustomStoryTagWeight(normalizedName: string, weight: WeightLevel | undefined) {
  if (typeof weight !== 'string') return
  const knowledge = tagsKnowledge.value || createEmptyTagsKnowledge()
  localData.story_tags = localData.story_tags.map((entry) => {
    if (!Array.isArray(entry)) return entry
    const [name] = entry
    const resolved = resolveStoryTagName(name, knowledge)
    if (!resolved.matched && normalizeStoryTagDisplayName(name) === normalizedName) {
      return [sanitizeStoryTagName(name), weight] as [string, WeightLevel]
    }
    return entry
  }) as any
}

function removeCustomStoryTag(normalizedName: string) {
  const knowledge = tagsKnowledge.value || createEmptyTagsKnowledge()
  localData.story_tags = localData.story_tags.filter((entry) => {
    if (!Array.isArray(entry)) return false
    const [name] = entry
    const resolved = resolveStoryTagName(name, knowledge)
    return Boolean(resolved.matched || normalizeStoryTagDisplayName(name) !== normalizedName)
  }) as any
}

// 随机化
function randomizeAll() {
  randomizeTheme()
  randomizeAudience()
  randomizePerson()
  randomizeStoryTags()
  randomizeRelationship()
}

function randomizeTheme() {
  if (!themeOptions.value.length) return
  const mainTheme = themeOptions.value[Math.floor(Math.random() * themeOptions.value.length)]
  const subTheme = mainTheme.children[Math.floor(Math.random() * mainTheme.children.length)]
  localData.theme = `${mainTheme.value}-${subTheme.value}`
}

function randomizeStoryTags() {
  const count = Math.floor(Math.random() * 3) + 3 // 3 到 5 个
  const shuffled = [...categoryOptions.value].sort(() => 0.5 - Math.random())
  const nextFormalTags = shuffled.slice(0, count).map(tag => {
    const weight = WEIGHT_LEVELS[Math.floor(Math.random() * WEIGHT_LEVELS.length)]
    return [tag, weight as any]
  })
  const preservedCustomTags = customStoryTags.value.map((tag) => [tag.name, tag.weight] as [string, WeightLevel])
  localData.story_tags = [...nextFormalTags, ...preservedCustomTags] as any
}

function randomizeRelationship() {
  if (!relationshipOptions.value.length) return
  localData.affection = relationshipOptions.value[Math.floor(Math.random() * relationshipOptions.value.length)]
}

function randomizeAudience() {
  if (!audienceOptions.value.length) return
  localData.audience = audienceOptions.value[Math.floor(Math.random() * audienceOptions.value.length)] as any
}

function randomizePerson() {
  if (!personOptions.value.length) return
  localData.narrative_person = personOptions.value[Math.floor(Math.random() * personOptions.value.length)] as any
}

onMounted(async () => {
  try {
    const knowledge = await loadTagsKnowledge()
    tagsKnowledge.value = knowledge
    themeOptions.value = knowledge.themeOptions
    categoryOptions.value = knowledge.categoryOptions
    relationshipOptions.value = knowledge.affectionOptions
    audienceOptions.value = knowledge.audienceOptions
    personOptions.value = knowledge.personOptions
  } catch {}
})

const fallbackInfo = computed(() => collectTagsFallbackInfo(localData, tagsKnowledge.value || createEmptyTagsKnowledge()))
// ----------------- 合并逻辑结束 -----------------
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

/* 原 Step0TagSelection 样式 */
.tag-selection-container {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.category-block {
  margin-bottom: 24px;
}
.category-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.category-block h3 {
  margin-bottom: 0;
  font-size: 1.1em;
  font-weight: 600;
  border-left: 4px solid var(--el-color-primary);
  padding-left: 8px;
  color: var(--text-color-primary);
}

.story-tags-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 15px;
}

.story-tag-item {
  display: flex;
  align-items: center;
  gap: 10px;
}

.custom-tag-input-row {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-top: 12px;
}

.custom-story-tags-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.custom-story-tag-item {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.custom-story-tag-name {
  max-width: 100%;
}

.custom-story-tags-empty {
  margin-top: 12px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.weight-input {
  width: 70px;
}

.unmatched-block {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  flex-wrap: wrap;
}

.unmatched-block--stacked {
  align-items: flex-start;
  flex-direction: column;
}

.unmatched-label {
  color: var(--el-color-warning-dark-2);
  font-size: 13px;
  font-weight: 600;
}

.unmatched-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.el-radio-group {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.el-radio.is-bordered {
  margin: 0;
}
</style> 
