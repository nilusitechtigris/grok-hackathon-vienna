#!/bin/sh
# Run an agent in a Docker sandbox on a throwaway clone of your last commit.
# The repo is mounted read-only; changes come back only as branch sandbox/<name>.
#
#   scripts/sandbox.sh <name>                     # shell inside the sandbox
#   scripts/sandbox.sh <name> grok                # interactive Grok, pstack loaded
#   scripts/sandbox.sh <name> grok --always-approve -p "/poteto-mode <task>"
#
# First run in a fresh volume: `grok login --device-auth` inside the sandbox.
# Keys: only XAI_API_KEY, GROK_MODEL and ANTHROPIC_API_KEY pass in, from your environment.
set -eu
cd "$(dirname "$0")/.."
command -v docker >/dev/null 2>&1 || PATH="$PATH:/Applications/Docker.app/Contents/Resources/bin"

name=${1:-}
case $name in
  "" | *[!a-z0-9-]*) echo "usage: scripts/sandbox.sh <name> [command...]  (name: a-z, 0-9, -)" >&2; exit 2 ;;
esac
shift
[ $# -gt 0 ] || set -- bash

image=hackathon-sandbox
branch=sandbox/$name
if git show-ref --verify --quiet "refs/heads/$branch"; then
  echo "Branch $branch already exists. Review or delete it first: git branch -D $branch" >&2; exit 1
fi
docker image inspect "$image" >/dev/null 2>&1 || docker build -t "$image" sandbox

mkdir -p .sandbox
rm -f ".sandbox/$name.bundle"
if [ -t 0 ]; then tty=-it; else tty=-i; fi

set +e
docker run --rm $tty --name "hackathon-$name" \
  --cap-drop ALL --security-opt no-new-privileges --pids-limit 512 --memory 4g --cpus 4 \
  -v "$PWD:/src:ro" -v "$PWD/.sandbox:/out" \
  -v hackathon-grok:/home/node/.grok -v hackathon-claude:/home/node/.claude \
  -e XAI_API_KEY -e GROK_MODEL -e ANTHROPIC_API_KEY \
  -e BRANCH="$branch" -e NAME="$name" \
  "$image" sh -c '
    git clone -q --no-hardlinks /src /work && cd /work && git switch -q -c "$BRANCH" || exit 1
    "$@"; status=$?
    git add -A && git commit -q -m "sandbox $NAME: uncommitted work" 2>/dev/null
    if [ "$(git rev-list --count origin/HEAD..HEAD)" -gt 0 ]; then
      git bundle create -q "/out/$NAME.bundle" "origin/HEAD..$BRANCH"
    fi
    exit $status' sh "$@"
status=$?
set -e

if [ -f ".sandbox/$name.bundle" ]; then
  git fetch -q ".sandbox/$name.bundle" "$branch:$branch"
  echo "Sandbox work is on branch $branch:"
  git log --oneline "HEAD..$branch"
  echo "Review: git diff HEAD...$branch    Keep: git merge $branch    Drop: git branch -D $branch"
else
  echo "No changes came out of the sandbox."
fi
exit $status
