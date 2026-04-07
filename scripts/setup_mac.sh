#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${ROOT_DIR}"

PYTHON_BIN=""
PYTHON_VERSION=""

print_step() {
  echo
  echo "==> $1"
}

fail() {
  echo
  echo "错误：$1" >&2
  exit 1
}

pick_python() {
  if command -v python3.11 >/dev/null 2>&1; then
    PYTHON_BIN="$(command -v python3.11)"
    PYTHON_VERSION="$("${PYTHON_BIN}" -c 'import sys; print(".".join(map(str, sys.version_info[:3])))')"
    return
  fi

  if ! command -v python3 >/dev/null 2>&1; then
    fail "没有找到 python3.11，也没有找到 python3。请先安装 Python 3.11。"
  fi

  PYTHON_BIN="$(command -v python3)"
  PYTHON_VERSION="$("${PYTHON_BIN}" -c 'import sys; print(".".join(map(str, sys.version_info[:3])))')"
  if ! "${PYTHON_BIN}" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)' >/dev/null 2>&1; then
    fail "当前检测到的 Python 版本是 ${PYTHON_VERSION}。请先安装 Python 3.11，然后重新运行 npm run setup:mac。"
  fi
}

print_step "检查 Xcode Command Line Tools"
if ! xcode-select -p >/dev/null 2>&1; then
  fail "没有检测到 Xcode Command Line Tools。请先运行 xcode-select --install。"
fi
echo "已检测到 Xcode Command Line Tools。"

print_step "检查 npm"
if ! command -v npm >/dev/null 2>&1; then
  fail "没有检测到 npm。请先安装 Node.js（建议 20 或更新版本）。"
fi
echo "npm 版本：$(npm --version)"

print_step "检查 Python"
pick_python
echo "将使用 Python：${PYTHON_BIN}"
echo "Python 版本：${PYTHON_VERSION}"

print_step "准备后端虚拟环境"
if [ ! -d "backend/.venv" ]; then
  "${PYTHON_BIN}" -m venv backend/.venv
  echo "已创建 backend/.venv"
else
  echo "已存在 backend/.venv，继续复用。"
fi

print_step "安装后端依赖"
backend/.venv/bin/python -m pip install --upgrade pip
backend/.venv/bin/python -m pip install -r backend/requirements.txt

print_step "安装前端依赖"
npm --prefix frontend install

print_step "准备后端配置文件"
if [ ! -f "backend/.env" ]; then
  cp backend/.env.example backend/.env
  echo "已从 backend/.env.example 复制出 backend/.env"
else
  echo "backend/.env 已存在，保留现有配置。"
fi

print_step "完成"
echo "Mac 本地初始化完成。"
echo "默认会使用 SQLite，本地运行不需要 Neo4j。"
echo "下一步请执行：npm run dev:mac"
