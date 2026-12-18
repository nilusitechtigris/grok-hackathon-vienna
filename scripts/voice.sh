#!/usr/bin/env bash
# Renders the film's narration clips (app/public/voice/) from the table in docs/narration.md
# with Kokoro-82M (Apache-2.0). Usage: scripts/voice.sh [voice]   (default af_heart)
# MODEL_DIR overrides where the model is kept (default ~/.cache/once-voice).
set -euo pipefail
cd "$(dirname "$0")/.."

MODEL_DIR=${MODEL_DIR:-$HOME/.cache/once-voice}
RELEASE=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
mkdir -p "$MODEL_DIR"

# The release publishes no digests; these match its byte sizes and the Hugging Face mirror fastrtc/kokoro-onnx.
while read -r sha file; do
  [ -f "$MODEL_DIR/$file" ] || curl -fL --retry 3 -sS -o "$MODEL_DIR/$file" "$RELEASE/$file"
  echo "$sha  $MODEL_DIR/$file" | shasum -a 256 -c --quiet
done <<'EOF'
7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5 kokoro-v1.0.onnx
bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d voices-v1.0.bin
EOF

uv run --no-project --python 3.12 --with kokoro-onnx==0.6.1 --with soundfile==0.14.0 \
  python -I scripts/voice.py "$MODEL_DIR" "${1:-af_heart}"
