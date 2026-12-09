import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * `api/index.ts` is bundled on its own as a serverless function. If it imports
 * from `../src`, the deployment either drags the client tree across the boundary
 * or fails to bundle, and every /api route starts answering with the host's own
 * 404 HTML — which the client surfaces as "authentication service unavailable".
 *
 * This test locks that boundary so it cannot regress.
 */
test('api entry point stays self-contained (no imports from ../src)', () => {
  const apiPath = path.resolve(process.cwd(), 'api/index.ts');
  const source = fs.readFileSync(apiPath, 'utf8');

  const offending = source
    .split('\n')
    .map((line, idx) => ({ line: line.trim(), idx: idx + 1 }))
    .filter(({ line }) => /from\s+['"]\.\.\/src\//.test(line) || /from\s+['"]\.\/src\//.test(line));

  assert.deepEqual(
    offending,
    [],
    `api/index.ts must not import from src/: ${offending.map((o) => `line ${o.idx}: ${o.line}`).join('; ')}`
  );

  // Runtime imports from the client tree would be bundled, but bare `src/...`
  // require calls would also break at runtime on the serverless host.
  assert.ok(
    !/require\(\s*['"][^'"]*\.\.\/src\//.test(source),
    'api/index.ts must not require() anything from src/'
  );
});

test('api entry point only depends on packages it can resolve on the host', () => {
  const apiPath = path.resolve(process.cwd(), 'api/index.ts');
  const source = fs.readFileSync(apiPath, 'utf8');
  const pkg = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')
  ) as { dependencies?: Record<string, string> };

  const bareImports = Array.from(
    source.matchAll(/^\s*import\s+(?:[\s\S]*?)\s+from\s+['"]([^'"]+)['"]/gm)
  )
    .map((m) => m[1])
    .filter((spec) => !spec.startsWith('node:') && !spec.startsWith('.') && !spec.startsWith('..'));

  const toPackageName = (spec: string): string => {
    if (spec.startsWith('@')) {
      const [scope, pkgName] = spec.split('/');
      return pkgName ? `${scope}/${pkgName}` : spec;
    }
    return spec.split('/')[0];
  };

  for (const spec of new Set(bareImports)) {
    const pkgName = toPackageName(spec);
    assert.ok(
      pkg.dependencies && pkgName in pkg.dependencies,
      `"${spec}" (package "${pkgName}") is imported by api/index.ts but missing from dependencies`
    );
  }
});

test('api directory exposes only index.ts as a Vercel Serverless Function', () => {
  const apiDir = path.resolve(process.cwd(), 'api');
  const entries = fs.readdirSync(apiDir);
  const deployable = entries.filter(
    (name) => !name.startsWith('_') && !name.startsWith('.') && /\.(?:[cm]?[jt]s)$/.test(name)
  );
  assert.deepEqual(
    deployable,
    ['index.ts'],
    `Vercel builds every non-underscore file under api/ as its own function. Move helpers/tests into api/_lib/: found ${deployable.join(', ')}`
  );
});
