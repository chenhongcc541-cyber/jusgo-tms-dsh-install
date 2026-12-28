#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm test
node --test acceptance/evidence.test.mjs
cd acceptance/skills/international-tms-chat-qa
node scripts/run.mjs test
node scripts/run.mjs demo >/dev/null
echo "离线检查完成。继续按 RUN.md 执行 DSH 宿主和 UAT 验收，尚未发布。"
