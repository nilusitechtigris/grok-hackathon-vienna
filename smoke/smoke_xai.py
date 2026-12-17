# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["openai>=2", "langfuse>=3", "httpx"]
# ///
"""Hackathon smoke test: checks your xAI (Grok) key and, optionally, Langfuse tracing.

Keys come from the environment, never from a tracked file. From the repo root:

    uv run --env-file .env.local smoke/smoke_xai.py      # .env.local is git-ignored
    hkeys run -- uv run smoke/smoke_xai.py               # or from the Keychain via hkeys

Optional: set LANGFUSE_PUBLIC_KEY / LANGFUSE_SECRET_KEY to also send a trace.
"""

import os
import sys
import time

import httpx

BASE = os.environ.get("XAI_BASE_URL", "https://api.x.ai/v1")
key = os.environ.get("XAI_API_KEY")
if not key:
    sys.exit(
        "XAI_API_KEY is not set.\n"
        "  cp env.example .env.local, fill in XAI_API_KEY, then run:\n"
        "  uv run --env-file .env.local smoke/smoke_xai.py"
    )

# 1) Is the key valid, and which models does it unlock?
r = httpx.get(f"{BASE}/models", headers={"Authorization": f"Bearer {key}"}, timeout=20)
if r.status_code != 200:
    sys.exit(f"❌ xAI API answered HTTP {r.status_code}: {r.text[:300]}")
models = sorted(m["id"] for m in r.json().get("data", []))
print("✅ xAI key works. Models this key can use:")
for m in models:
    print("    ", m)

model = os.environ.get("GROK_MODEL") or next(
    (m for m in ("grok-4.7", "grok-4.6", "grok-4.5", "grok-4.3") if m in models),
    models[0] if models else None,
)
if not model:
    sys.exit("❌ No models listed for this key.")

# 2) One real call (traced to Langfuse when its keys are present).
use_langfuse = bool(os.environ.get("LANGFUSE_PUBLIC_KEY") and os.environ.get("LANGFUSE_SECRET_KEY"))
if use_langfuse:
    os.environ.setdefault("LANGFUSE_BASE_URL", "https://cloud.langfuse.com")  # EU region
    os.environ.setdefault("LANGFUSE_HOST", os.environ["LANGFUSE_BASE_URL"])
    from langfuse.openai import OpenAI  # drop-in wrapper that records traces
else:
    from openai import OpenAI

client = OpenAI(base_url=BASE, api_key=key)
t0 = time.time()
try:
    text = client.responses.create(model=model, input="Reply with exactly one word: ready").output_text
    api = "responses"
except Exception as e:  # fall back to the older endpoint
    print(f"   (responses API failed: {type(e).__name__}; trying chat.completions)")
    out = client.chat.completions.create(
        model=model, messages=[{"role": "user", "content": "Reply with exactly one word: ready"}]
    )
    text, api = out.choices[0].message.content, "chat.completions"
print(f"✅ {model} via {api} answered {text.strip()!r} in {time.time() - t0:.1f}s")

if use_langfuse:
    try:
        from langfuse import get_client

        get_client().flush()
        print(f"✅ Trace sent to Langfuse ({os.environ['LANGFUSE_BASE_URL']})")
    except Exception as e:
        print(f"⚠️  Langfuse flush failed: {e}")
else:
    print("ℹ️  Langfuse not configured (optional): set LANGFUSE_PUBLIC_KEY / LANGFUSE_SECRET_KEY")
