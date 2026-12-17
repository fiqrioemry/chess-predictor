// Copies the official Stockfish WASM build (lite, single-threaded) from the npm
// package into public/engine so Vite serves it as a static Web Worker script.
// The single-threaded build needs no COOP/COEP headers.
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "stockfish", "bin");
const dst = join(root, "public", "engine");
const files = ["stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"];

if (!existsSync(src)) {
  console.error("stockfish package not installed; run `bun install` first");
  process.exit(1);
}
mkdirSync(dst, { recursive: true });
for (const f of files) copyFileSync(join(src, f), join(dst, f));
console.log(`engine copied to ${dst}`);
