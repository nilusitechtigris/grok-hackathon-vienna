#!/bin/sh
# One-time setup for each teammate. Safe to re-run.
set -eu
cd "$(dirname "$0")/.."

PSTACK_REF=v1.0.0
missing=0
ok()   { printf '  ok    %s\n' "$1"; }
miss() { printf '  MISS  %s: %s\n' "$1" "$2"; missing=1; }
opt()  { printf '  --    %s: %s\n' "$1" "$2"; }

echo "Required tools"
for t in git gh uv node; do
  if command -v "$t" >/dev/null 2>&1; then ok "$t"; else miss "$t" "install it first"; fi
done
if command -v node >/dev/null 2>&1; then
  major=$(node -p 'process.versions.node.split(".")[0]')
  [ "$major" -ge 20 ] || miss "node $major" "needs Node 20 or later"
fi
if command -v gitleaks >/dev/null 2>&1; then ok gitleaks; else miss gitleaks "brew install gitleaks (secret scan before pushing)"; fi

echo "Agents"
if command -v claude >/dev/null 2>&1; then ok claude; else opt claude "optional: npm i -g @anthropic-ai/claude-code"; fi
if command -v grok >/dev/null 2>&1; then ok grok; else opt grok "curl -fsSL https://x.ai/cli/unified/install.sh | bash"; fi

echo "Sandboxes"
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then ok "docker (running)"
elif command -v docker >/dev/null 2>&1; then opt docker "installed but not running: open Docker.app"
else opt docker "optional, for local agent sandboxes: install Docker Desktop and open it once"; fi

echo "pstack ($PSTACK_REF)"
if command -v grok >/dev/null 2>&1; then
  if grok plugin list 2>/dev/null | grep -q pstack; then
    ok "Grok Build: already installed"
  else
    echo "  Installing for Grok Build (it will ask you to trust the plugin)..."
    grok plugin install "michael-denyer/pstack-claude@$PSTACK_REF#plugins/pstack"
    grok plugin enable pstack
    ok "Grok Build: installed. Start a new grok session and type /poteto-mode"
  fi
fi
echo "  Claude Code: declared in .claude/settings.json. Run 'claude' here, trust the folder, accept the plugin install, then check /plugin."

echo "impeccable"
echo "  Vendored in .claude/ and .cursor/: nothing to install."
echo "  On first use it downloads its checksum-verified engine into ~/.impeccable/bin."

echo "Keys"
if [ -f .env.local ]; then ok ".env.local exists"; else opt ".env.local" "cp env.example .env.local, then fill it in (git-ignored)"; fi

[ "$missing" -eq 0 ] && echo "Ready." || { echo "Fix the MISS lines above, then re-run."; exit 1; }
