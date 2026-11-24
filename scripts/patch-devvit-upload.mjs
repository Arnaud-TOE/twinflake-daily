/**
 * Work around Devvit upload failures on slow uplinks (reddit/devvit#302).
 *
 * The CLI always builds an internal "blocks" bundle WITHOUT minification and
 * WITH an external source map, then sends both inside the AppVersion/Create
 * JSON request (~6 MB on a fresh React template). On a slow upload link the
 * request takes ~90 s and the server answers 401 "You must be logged in to
 * upload a new app version". Minifying that bundle and dropping its source map
 * shrinks the request a lot. Idempotent; runs on postinstall.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

const patches = [
  {
    file: path.join(root, 'node_modules/@devvit/cli/dist/util/Bundler.js'),
    from: /minify: 'None'/g,
    to: "minify: 'All'",
  },
  {
    file: path.join(root, 'node_modules/@devvit/build-pack/esbuild/ESBuildPack.js'),
    from: /sourcemap: 'external'/g,
    to: 'sourcemap: false',
  },
  {
    // Gzip large RPC bodies (Reddit's API accepts Content-Encoding: gzip):
    // the Create request drops from ~3.3 MB to ~0.5 MB.
    file: path.join(root, 'node_modules/@devvit/cli/dist/util/fetch-twirp-rpc.js'),
    from: /body: data instanceof Uint8Array \? data : JSON\.stringify\(data\),/,
    to:
      "body: ((raw) => { const size = typeof raw === 'string' ? Buffer.byteLength(raw) : raw.byteLength; " +
      "if (size < 65536) return raw; headers.set('content-encoding', 'gzip'); " +
      "return globalThis.process.getBuiltinModule('node:zlib').gzipSync(raw); })" +
      '(data instanceof Uint8Array ? data : JSON.stringify(data)),',
  },
];

let changed = 0;
for (const patch of patches) {
  if (!existsSync(patch.file)) {
    console.warn(`[patch-devvit-upload] not found, skipped: ${patch.file}`);
    continue;
  }
  const before = readFileSync(patch.file, 'utf8');
  const after = before.replace(patch.from, patch.to);
  if (after !== before) {
    writeFileSync(patch.file, after);
    changed += 1;
  }
}
console.log(`[patch-devvit-upload] ${changed} file(s) patched`);
