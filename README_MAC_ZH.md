# ai-writer Mac 本地快速开始

这份说明只给 Mac 用户用，尽量少命令、少概念。

## 先做什么

在项目根目录打开终端，先执行：

```bash
npm run setup:mac
```

这一步会自动完成：

- 检查 Xcode Command Line Tools
- 检查 Node.js / npm
- 检查 Python 3.11
- 创建后端虚拟环境
- 安装前后端依赖
- 自动准备 `backend/.env`

## 再做什么

初始化完成后，直接启动：

```bash
npm run dev:mac
```

这一步会自动完成：

- 启动后端
- 等后端就绪
- 再启动前端界面

正常情况下，你只需要记住上面这两条命令。

## 启动失败看哪里

如果 `npm run dev:mac` 没有成功启动，请先看这里：

- 后端日志：`logs/backend.log`

最常见的处理顺序：

1. 先重新执行一次 `npm run setup:mac`
2. 再执行 `npm run dev:mac`
3. 如果还是失败，就把 `logs/backend.log` 里的最后几十行发出来看

## 额外说明

- 本地默认使用 SQLite，不需要 Neo4j。
- xAI / Grok 的填写方法看：[docs/xai_grok_setup_zh.md](./docs/xai_grok_setup_zh.md)
- 最简单的写作流程看：[docs/minimal_writing_flow_zh.md](./docs/minimal_writing_flow_zh.md)
