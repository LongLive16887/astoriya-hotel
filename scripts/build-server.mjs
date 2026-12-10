// Bundles the server into one file, build/server/index.mjs. It includes the React code of the
// public site, which the server renders into pages (src/entry-server.tsx).
import { build } from 'esbuild'

await build({
  entryPoints: ['server/main.ts'],
  outfile: 'build/server/index.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  jsx: 'automatic',
  // Style sheets are for the browser; Vite builds them with the site.
  loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"' },
  // Packages written as CommonJS (React) call require() for Node's own modules.
  banner: { js: "import { createRequire as __createRequire } from 'node:module';\nconst require = __createRequire(import.meta.url);" },
  logLevel: 'warning',
})
