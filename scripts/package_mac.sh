#!/bin/bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_PYTHON="$ROOT_DIR/backend/.venv/bin/python"

echo "==> 写书姬 Mac 打包开始"

if ! xcode-select -p >/dev/null 2>&1; then
  echo "未检测到 Xcode Command Line Tools，请先安装后重试。"
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "未检测到 npm，请先安装 Node.js 后重试。"
  exit 1
fi

if [ ! -x "$BACKEND_PYTHON" ]; then
  echo "未找到 backend/.venv，请先执行 npm run setup:mac"
  exit 1
fi

if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "未找到前端依赖，请先执行 npm run setup:mac"
  exit 1
fi

if ! "$BACKEND_PYTHON" -c "import PyInstaller" >/dev/null 2>&1; then
  echo "==> 安装后端打包依赖 PyInstaller"
  "$BACKEND_PYTHON" -m pip install pyinstaller
fi

echo "==> 打包后端"
"$BACKEND_PYTHON" -m PyInstaller \
  --noconfirm \
  --clean \
  --distpath "$ROOT_DIR/backend/dist" \
  --workpath "$ROOT_DIR/backend/build" \
  "$ROOT_DIR/backend/NovelForgeBackend.spec"

echo "==> 打包前端 Mac 应用"
npm --prefix "$ROOT_DIR/frontend" run build:mac

echo "==> 打包完成"
echo "App 路径：$ROOT_DIR/frontend/dist/mac-arm64/写书姬.app"
