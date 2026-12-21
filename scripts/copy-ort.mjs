// Copie les binaires WASM d'ONNX Runtime dans public/ort/ : servis par l'application elle-même
// (pas de CDN tiers), ce qui permet une CSP stricte et le fonctionnement derrière un proxy d'entreprise.
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
const src = join(process.cwd(), "node_modules", "onnxruntime-web", "dist");
const dst = join(process.cwd(), "public", "ort");
mkdirSync(dst, { recursive: true });
// Variante utilisée par Transformers.js sur le backend WASM (sans WebGPU).
const keep = (f) => /^ort-wasm-simd-threaded\.(asyncify\.)?(mjs|wasm)$/.test(f);
const files = readdirSync(src).filter(keep);
for (const f of files) cpSync(join(src, f), join(dst, f));
console.log(`ort: ${files.length} fichiers copiés dans public/ort/`);
