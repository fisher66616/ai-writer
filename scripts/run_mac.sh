#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${ROOT_DIR}"

BACKEND_PID=""
BACKEND_LOG="${ROOT_DIR}/logs/backend.log"

print_step() {
  echo
  echo "==> $1"
}

fail() {
  echo
  echo "错误：$1" >&2
  exit 1
}

cleanup() {
  if [ -n "${BACKEND_PID}" ] && kill -0 "${BACKEND_PID}" >/dev/null 2>&1; then
    echo
    echo "正在关闭后端进程..."
    kill "${BACKEND_PID}" >/dev/null 2>&1 || true
    wait "${BACKEND_PID}" 2>/dev/null || true
  fi
}

trap cleanup INT TERM EXIT

print_step "检查运行环境"
[ -d "backend/.venv" ] || fail "没有找到 backend/.venv。请先执行 npm run setup:mac。"
[ -d "frontend/node_modules" ] || fail "没有找到 frontend/node_modules。请先执行 npm run setup:mac。"
[ -f "backend/.env" ] || fail "没有找到 backend/.env。请先执行 npm run setup:mac。"

mkdir -p logs
: > "${BACKEND_LOG}"

print_step "启动后端"
backend/.venv/bin/python backend/run_backend.py >> "${BACKEND_LOG}" 2>&1 &
BACKEND_PID=$!
echo "后端日志：${BACKEND_LOG}"

print_step "等待后端就绪"
attempts=60
until curl --silent --fail http://127.0.0.1:54321/ >/dev/null 2>&1; do
  if ! kill -0 "${BACKEND_PID}" >/dev/null 2>&1; then
    echo "后端提前退出。请查看：${BACKEND_LOG}" >&2
    tail -n 40 "${BACKEND_LOG}" || true
    exit 1
  fi
  attempts=$((attempts - 1))
  if [ "${attempts}" -le 0 ]; then
    echo "等待后端启动超时。请查看：${BACKEND_LOG}" >&2
    tail -n 40 "${BACKEND_LOG}" || true
    exit 1
  fi
  sleep 1
done
echo "后端已就绪：http://127.0.0.1:54321/"

print_step "启动前端"
echo "关闭当前命令或按 Ctrl+C 时，会自动关闭后端。"
npm --prefix frontend run dev
