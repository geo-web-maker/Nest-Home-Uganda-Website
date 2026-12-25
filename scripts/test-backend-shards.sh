#!/usr/bin/env bash
# Backend tests without MongoDB, split into shards. Tests needing MongoDB are skipped.
# Usage: scripts/test-backend-shards.sh [shard|all] [total]   (defaults: all 8)
# LIST=1 prints the files in each shard without running them.
set -u
cd "$(dirname "$0")/../backend" || exit 2
want="${1:-all}"; total="${2:-8}"
if [ "$want" = all ]; then shards=$(seq 1 "$total"); else shards="$want"; fi
mkdir -p test-results
failed=()
for n in $shards; do
  # Largest files first, dealt back and forth so shards are of similar size.
  mapfile -t files < <(find tests -name 'test_*.py' -printf '%s %p\n' | sort -k1,1nr -k2 |
    awk -v t="$total" -v n="$n" '{i=(NR-1)%(2*t); s=(i<t)?i+1:2*t-i; if (s==n) print $2}')
  [ "${#files[@]}" -gt 0 ] || { echo "Shard $n has no files"; failed+=("$n"); continue; }
  echo "== shard $n/$total: ${#files[@]} files"
  if [ -n "${LIST:-}" ]; then printf '%s\n' "${files[@]}"; continue; fi
  # CI must be unset: the mongo fixture fails instead of skipping when CI is set.
  env -u CI -u TEST_MONGODB_URI python -m pytest -q -rfE --continue-on-collection-errors \
    "${files[@]}" 2>&1 | tee "test-results/shard-$n.log"
  [ "${PIPESTATUS[0]}" -eq 0 ] || failed+=("$n")
done
if [ "${#failed[@]}" -gt 0 ]; then echo "Failed shards: ${failed[*]}"; exit 1; fi
