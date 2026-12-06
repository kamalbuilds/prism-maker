// Vercel Build Output API: one self-contained ESM bundle per API route plus the built dashboard.
// Bundling sidesteps Vercel's module loader, which cannot require() ESM-only packages deep in the SDK tree.
import { cpSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const { build } = createRequire(join(realpathSync(join(root, 'node_modules/tsx')), 'package.json'))('esbuild');
const out = join(root, '.vercel/output');
const ROUTES = ['state', 'news'];

rmSync(out, { recursive: true, force: true });
cpSync(join(root, 'web/dist'), join(out, 'static'), { recursive: true });
for (const name of ROUTES) {
  const dir = join(out, 'functions/api', name + '.func');
  mkdirSync(dir, { recursive: true });
  await build({
    stdin: { contents: name === 'news' ? `import { newsApp } from './src/news/seller.ts'; export default newsApp(process.env.NEWS_PAY_TO, '/api/news');` : `import { GET } from './api/_lib/${name}.ts'; import { toNode } from './api/_lib/http.ts'; export { GET }; export default toNode(GET);`, resolveDir: root, loader: 'ts', sourcefile: name + '.entry.ts' },
    bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: join(dir, 'index.mjs'), logLevel: 'warning',
    banner: { js: "import { createRequire as __cr } from 'node:module'; import { fileURLToPath as __fu } from 'node:url'; import { dirname as __dn } from 'node:path'; const require = __cr(import.meta.url); const __filename = __fu(import.meta.url); const __dirname = __dn(__filename);" },
  });
  if (name === 'state') {
    // One chain read at build time becomes the page's first paint and the function's last resort. A failed read ships neither.
    try {
      const { GET } = await import(pathToFileURL(join(dir, 'index.mjs')).href);
      let res, text;
      for (let i = 0; i < 2; i++) { res = await GET(); text = await res.text(); if (res.status === 200) break; }
      if (res.status !== 200 || !JSON.parse(text).log?.length) throw new Error('status ' + res.status + ' ' + text.slice(0, 200));
      writeFileSync(join(dir, 'snapshot.json'), text);
      writeFileSync(join(out, 'static/state.snapshot.json'), text);
      console.log('state snapshot:', text.length, 'bytes');
    } catch (e) { console.warn('state snapshot skipped:', e.message); }
  }
  writeFileSync(join(dir, '.vc-config.json'), JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 60 }));
}
writeFileSync(join(out, 'config.json'), JSON.stringify({ version: 3, routes: [{ handle: 'filesystem' }, { src: '/(.*)', dest: '/index.html' }] }));
console.log('vercel output:', ROUTES.map(r => '/api/' + r).join(' '), '+ static');
process.exit(0); // the state snapshot import leaves chain clients open
