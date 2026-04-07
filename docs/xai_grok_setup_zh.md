# xAI / Grok 最省心配置

这份说明只讲最简单的用法。

## 在哪里配置

打开 ai-writer 以后，进入 LLM 配置界面，新增配置。

## Provider 怎么选

请选：

- `OpenAI兼容`

不要选：

- `OpenAI`

因为 xAI 这里走的是 OpenAI 兼容接口。

## API Key 填哪里

在 LLM 配置表单里的：

- `API Key`

把你自己的 xAI Key 填进去即可。不要把 Key 写进仓库文件。

## Base URL 填什么

填这个：

```text
https://api.x.ai/v1
```

## 模型名填什么

推荐只配两个模型：

### 1. Grok 正文模型

- 显示名称：`Grok 正文模型`
- Provider：`OpenAI兼容`
- API Base：`https://api.x.ai/v1`
- 模型名：`grok-4.20-non-reasoning`

### 2. Grok 规划 / 审稿模型

- 显示名称：`Grok 规划/审稿模型`
- Provider：`OpenAI兼容`
- API Base：`https://api.x.ai/v1`
- 模型名：`grok-4.20-reasoning`

## 获取模型列表失败怎么办

可以直接继续。

如果“获取模型列表”按钮失败，不影响使用。你可以直接手填模型名：

- `grok-4.20-non-reasoning`
- `grok-4.20-reasoning`

## 两个推荐配置分别做什么

- `grok-4.20-non-reasoning`：正文主力模型，优先用来写章节正文。
- `grok-4.20-reasoning`：规划、设定、审稿、重写时使用。

## 最省心做法

如果你看到表单里有 xAI / Grok 快捷模板：

1. 先确认 Provider 选的是 `OpenAI兼容`
2. 点 `Grok 正文模板` 或 `Grok 规划/审稿模板`
3. 再自己填 `API Key`
4. 保存即可
