import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Hôtes autorisés pour le téléchargement du modèle d'embeddings (fichiers uniquement, jamais la requête).
 * Si NEXT_PUBLIC_MODEL_HOST pointe vers un hôte interne ou la même origine, seul celui-ci est autorisé.
 */
const modelHost = process.env.NEXT_PUBLIC_MODEL_HOST?.replace(/\/$/, "");
const modelOrigins = modelHost
  ? [new URL(modelHost, "https://localhost").origin].filter((o) => o !== "https://localhost")
  : ["https://huggingface.co", "https://*.huggingface.co", "https://*.hf.co"];

/**
 * CSP : connect-src limite les destinations réseau possibles du code de la page et du worker.
 * Une requête de recherche ne peut donc partir que vers l'origine du site (qui ne la reçoit jamais)
 * ou vers l'hôte du modèle (qui ne reçoit que des téléchargements de fichiers).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${modelOrigins.join(" ")}${isDev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
    resolveAlias: {
      sharp: { browser: "./src/lib/empty.ts" },
      "onnxruntime-node": { browser: "./src/lib/empty.ts" },
    },
  },
  // Les modules natifs de Transformers.js ne doivent jamais être embarqués côté serveur web.
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "sharp"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/ort/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
