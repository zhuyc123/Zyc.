#!/bin/zsh

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT=8040

cd "$ROOT_DIR" || exit 1
node "$ROOT_DIR/scripts/serve-dist.cjs" "$PORT" >/tmp/shengxue-zhixuan.log 2>&1 &
sleep 1
open "http://127.0.0.1:$PORT/"
