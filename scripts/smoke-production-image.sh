#!/usr/bin/env bash
# Starts a production image and checks that it can serve, scan, and convert.
# Usage: scripts/smoke-production-image.sh <image>
# Needs Chrome; set CHROME when it is not on PATH as google-chrome.
set -euo pipefail

image="${1:?usage: $(basename "$0") <image>}"
root="$(cd "$(dirname "$0")/.." && pwd)"

container="$(docker run -d -p 127.0.0.1::19520 -v "$root/ui/public:/assets:ro" "$image")"
cleanup() {
  local status=$?
  if [[ $status -ne 0 ]]; then
    echo "Smoke check failed. Container log:" >&2
    docker logs "$container" >&2 || true
  fi
  docker rm -f "$container" >/dev/null
}
trap cleanup EXIT

base="http://$(docker port "$container" 19520/tcp | head -n 1)"

# Missing files fall back to index.html with status 200, so check the type too.
expect_type() {
  local path="$1" want="$2" got
  got="$(curl -sS -m 60 -o /dev/null -w '%{http_code} %{content_type}' "$base$path")"
  if [[ "$got" != "200 $want"* ]]; then
    echo "GET $path: want 200 $want, got $got" >&2
    return 1
  fi
  echo "ok  $path ($want)"
}

curl -sSf -m 5 -o /dev/null --retry 30 --retry-delay 1 --retry-all-errors "$base/api/health" 2>/dev/null
echo "ok  server started"

expect_type / text/html

# A bundle that throws on load still serves index.html, but #root stays empty.
dom="$("${CHROME:-google-chrome}" --headless --no-sandbox --disable-gpu --log-level=3 --virtual-time-budget=10000 --dump-dom "$base/")"
if [[ "$dom" != *'id="root"'* || "$dom" == *'<div id="root"></div>'* ]]; then
  echo "GET /: the page is blank in a browser" >&2
  exit 1
fi
echo "ok  / renders"

expect_type /favicon.png image/png
expect_type /brand/aisets-logo.png image/png

docker exec "$container" aisets projects add /assets --json >/dev/null
docker exec "$container" aisets scan --json >/dev/null
asset="$(curl -sSf -m 60 "$base/api/catalog/items?limit=50" | jq -ce 'first(.items[] | select(.repoPath == "favicon-256.png"))')"
echo "ok  scan"

expect_type "$(jq -r .thumbnailUrl <<<"$asset")" image/png
docker exec "$container" sh -c 'ls ~/.cache/aisets/thumbs/*.png >/dev/null'
echo "ok  thumbnail cached"

for format in webp avif; do
  body="$(jq -c --arg format "$format" '{assetId: .id, operation: "convert-\($format)", outputFormat: $format, quality: 80}' <<<"$asset")"
  response="$(curl -sS -m 60 -H 'Content-Type: application/json' -d "$body" "$base/api/image-tools/assets/render-preview")"
  if ! token="$(jq -re .token <<<"$response")"; then
    echo "convert to $format: $response" >&2
    exit 1
  fi
  expect_type "/api/image-tools/preview/$token" "image/$format"
done
