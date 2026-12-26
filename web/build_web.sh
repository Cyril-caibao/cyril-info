#!/usr/bin/env bash
# 组装单文件前端（输出默认 ./CyrilInfo.html；同时生成 app.bundle.js 供 node --check）
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:-$ROOT/CyrilInfo.html}"
python3 "$ROOT/assemble.py" "$OUT"
if command -v node >/dev/null 2>&1; then node --check "$ROOT/app.bundle.js" && echo "node --check app.bundle.js OK"; fi
