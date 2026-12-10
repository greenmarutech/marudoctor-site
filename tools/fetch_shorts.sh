#!/usr/bin/env bash
# 유튜브 공식 썸네일을 내려받아 tools/src/shorts/_src_*.jpg 로 둡니다.
# (사이트는 이 원본을 WebP로 변환한 assets/img/shorts/{id}.webp 만 사용합니다.)
# 사용법: bash tools/fetch_shorts.sh
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p tools/src/shorts
ids=$(python3 -c "import json;print(' '.join(i['id'] for i in json.load(open('content/shorts.json'))['items']))")
for id in $ids; do
  out="tools/src/shorts/_src_${id}.jpg"
  if [ -f "$out" ]; then echo "skip $id"; continue; fi
  curl -fsS -o "$out" "https://i.ytimg.com/vi/${id}/hq720.jpg" && echo "ok $id"
done
