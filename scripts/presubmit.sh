#!/bin/sh
# Run before submitting: secrets, tests, and proof that the product was built during the hackathon.
set -e
cd "$(dirname "$0")/.."
echo "1/3 secret scan"; gitleaks git -v . >/dev/null && echo "    no leaks"
echo "2/3 tests"; node --test --test-concurrency=1 "app/test/*.test.ts" "antibody/test/*.test.ts" 2>&1 | grep -E "^ℹ (pass|fail)"
echo "3/3 provenance"; node scripts/provenance.mjs --strict --report docs/PROVENANCE.md >/dev/null && echo "    PASS, report in docs/PROVENANCE.md"
