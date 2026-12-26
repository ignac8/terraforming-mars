#!/usr/bin/env bash
# Builds ../assets/bot/bot.wasm, or the file that is given. Needs rustup, which gets the compiler that rust-toolchain.toml names.
# The same source gives the same bytes in every folder, so paths are taken out.
set -euo pipefail
cd "$(dirname "$0")"
root=$(rustc --print sysroot)
export RUSTFLAGS="--remap-path-prefix=$PWD=. --remap-path-prefix=$root=rust --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=cargo"
cargo build --release --locked --package tm-wasm --target wasm32-unknown-unknown --target-dir target
cp target/wasm32-unknown-unknown/release/tm_wasm.wasm "${1:-../assets/bot/bot.wasm}"
