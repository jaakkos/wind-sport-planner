#!/usr/bin/env bash
# Rebuild the route planner engine (crates/slakk-core) into src/lib/routePlanner/wasm.
# The output is committed, so CI and the Docker build need no Rust toolchain.
# Needs rustup and wasm-bindgen-cli at the version pinned in Cargo.lock.
set -euo pipefail
cd "$(dirname "$0")/.."

crate=crates/slakk-core
out=src/lib/routePlanner/wasm
want=$(grep -A1 '^name = "wasm-bindgen"$' "$crate/Cargo.lock" | sed -n 's/^version = "\(.*\)"/\1/p')
have=$(wasm-bindgen --version 2>/dev/null | awk '{print $2}' || true)
if [ "$have" != "$want" ]; then
  echo "wasm-bindgen $want is required (found: ${have:-none})." >&2
  echo "Run: cargo install wasm-bindgen-cli --version $want --locked" >&2
  exit 1
fi

rustup target add wasm32-unknown-unknown
RUSTFLAGS='-C target-feature=+simd128' cargo build --locked --release \
  --manifest-path "$crate/Cargo.toml" --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir "$out" \
  "$crate/target/wasm32-unknown-unknown/release/slakk_core.wasm"
