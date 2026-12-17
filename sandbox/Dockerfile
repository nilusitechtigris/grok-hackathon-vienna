# Agent sandbox: Grok Build, Claude Code and pstack in a container.
# Build and run it through scripts/sandbox.sh, which mounts the repo read-only
# and brings changes back only as a branch.
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git curl ca-certificates python3 ripgrep jq \
 && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.13.5 /uv /uvx /usr/local/bin/
RUN npm install -g pnpm @anthropic-ai/claude-code && npm cache clean --force

USER node
WORKDIR /home/node
ENV PATH=/home/node/.local/bin:/home/node/.grok/bin:$PATH
RUN git config --global safe.directory /src \
 && git config --global user.name sandbox \
 && git config --global user.email sandbox@localhost \
 && git config --global init.defaultBranch main

# Grok Build CLI and pstack, pinned to the same release as the repo.
RUN curl -fsSL https://x.ai/cli/unified/install.sh | bash
RUN grok plugin install "michael-denyer/pstack-claude@v1.0.0#plugins/pstack" --trust \
 && grok plugin enable pstack

WORKDIR /work
