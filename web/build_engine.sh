#!/usr/bin/env bash
# 重新编译 Rust 性能内核（力导向布局 + 流量仿真批量计算）并生成内嵌 base64 模块 js0a_wasm.js
# 依赖：rustup + wasm32-unknown-unknown 目标（rustup target add wasm32-unknown-unknown）
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
export PATH="/home/user/.cargo/bin:$PATH"
cd "$ROOT/engine"
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/cyril_engine.wasm "$ROOT/engine/cyril_engine.wasm"
python3 - "$ROOT" <<'PY'
import base64, sys, pathlib
root = pathlib.Path(sys.argv[1])
wasm = (root / 'engine' / 'cyril_engine.wasm').read_bytes()
b64 = base64.b64encode(wasm).decode('ascii')
out = root / 'js0a_wasm.js'
out.write_text('/* CyrilInfo 性能内核（Rust → WebAssembly，力导向布局 + 流量仿真批量计算） */\n'
               'const CYRIL_WASM_B64 = "' + b64 + '";\n', encoding='utf-8')
print('engine wasm', len(wasm), 'bytes; embedded js0a_wasm.js', out.stat().st_size, 'bytes')
PY
