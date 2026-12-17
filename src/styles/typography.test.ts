import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function readFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function collectFiles(dirRel: string, exts: string[]): string[] {
  const results: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === 'dist') continue;
        walk(full);
      } else if (exts.some((ext) => entry.name.endsWith(ext))) {
        results.push(full);
      }
    }
  };
  walk(path.join(ROOT, dirRel));
  return results;
}

const VOICE_TOKENS = [
  '--font-hero',
  '--font-heading',
  '--font-ui',
  '--font-chat',
  '--font-editorial',
  '--font-accent',
  '--font-hud',
  '--font-code',
] as const;

test('typography.css defines all 8 semantic voice tokens under both :root and html[lang="fa"]', () => {
  const css = readFile('src/styles/typography.css');

  const rootMatch = css.match(/:root\s*\{([\s\S]*?)\}/);
  const faMatch = css.match(/html\[lang="fa"\]\s*\{([\s\S]*?)\}/);

  assert.ok(rootMatch, ':root block must exist in typography.css');
  assert.ok(faMatch, 'html[lang="fa"] block must exist in typography.css');

  for (const token of VOICE_TOKENS) {
    assert.match(rootMatch[1], new RegExp(`${token}\\s*:`), `${token} missing in :root`);
    assert.match(faMatch[1], new RegExp(`${token}\\s*:`), `${token} missing in html[lang="fa"]`);
  }

  // Primary English & Persian voices mapped explicitly
  assert.match(rootMatch[1], /--font-hero:\s*'Syne'/);
  assert.match(rootMatch[1], /--font-heading:\s*'Chakra Petch'/);
  assert.match(rootMatch[1], /--font-ui:\s*'Bricolage Grotesque'/);
  assert.match(rootMatch[1], /--font-chat:\s*'Instrument Sans'/);
  assert.match(rootMatch[1], /--font-editorial:\s*'Newsreader'/);
  assert.match(rootMatch[1], /--font-accent:\s*'Fraunces'/);
  assert.match(rootMatch[1], /--font-hud:\s*'Azeret Mono'/);
  assert.match(rootMatch[1], /--font-code:\s*'JetBrains Mono'/);

  assert.match(faMatch[1], /--font-hero:\s*'Lalezar'/);
  assert.match(faMatch[1], /--font-heading:\s*'Mikhak'/);
  assert.match(faMatch[1], /--font-ui:\s*'Estedad Persian'/);
  assert.match(faMatch[1], /--font-chat:\s*'Shabnam'/);
  assert.match(faMatch[1], /--font-editorial:\s*'Parastoo'/);
  assert.match(faMatch[1], /--font-accent:\s*'Gulzar'/);
  assert.match(faMatch[1], /--font-hud:\s*'Azeret Mono',\s*'Mikhak'/);
  assert.match(faMatch[1], /--font-code:\s*'JetBrains Mono',\s*'Vazir Code'/);
});

test('typography system uses 100% open-source fonts and keeps Vazirmatn fallback-only', () => {
  const css = readFile('src/styles/typography.css');

  const forbidden = [
    'IRANSans',
    'Yekan',
    'Dana',
    'Peyda',
    'Anjoman',
    'Kalameh',
    'Morabba',
    "'Inter'",
    "'Roboto'",
    "'Open Sans'",
    "'Arial'",
    "'Poppins'",
    "'Montserrat'",
  ];

  for (const name of forbidden) {
    assert.equal(css.includes(name), false, `Forbidden font ${name} found in typography.css`);
  }

  // Ensure Vazirmatn is never first in any html[lang="fa"] voice token
  const faMatch = css.match(/html\[lang="fa"\]\s*\{([\s\S]*?)\}/);
  assert.ok(faMatch);
  for (const line of faMatch[1].split('\n')) {
    if (line.includes('--font-')) {
      assert.equal(
        /:\s*'Vazirmatn'/.test(line),
        false,
        `Vazirmatn must only be fallback, found as primary in: ${line.trim()}`
      );
    }
  }
});

test('KaTeX math blocks and BiDi isolation are strictly protected from global/RTL overrides', () => {
  const typoCss = readFile('src/styles/typography.css');
  const indexCss = readFile('src/index.css');

  // Index CSS imports typography.css first after tailwindcss
  assert.match(indexCss, /@import\s+"\.\/styles\/typography\.css";/);

  // Zero unguarded wildcard font or letter-spacing rules in either stylesheet
  assert.equal(/^\s*\*\s*\{[^}]*font-family/m.test(typoCss), false);
  assert.equal(/^\s*\*\s*\{[^}]*font-family/m.test(indexCss), false);
  assert.equal(/html\[lang="fa"\]\s+\*\s*\{[^}]*letter-spacing/m.test(typoCss), false);
  assert.equal(/html\[lang="fa"\]\s+\*\s*\{[^}]*letter-spacing/m.test(indexCss), false);

  // Guarded RTL letter-spacing excludes .katex and .katex *
  assert.match(
    typoCss,
    /html\[lang="fa"\]\s+:not\(\.katex\):not\(\.katex \*\):not\(\.katex-display\):not\(\.katex-display \*\)/
  );

  // .katex and .katex-display enforce LTR isolate + horizontal scroll for display math
  assert.match(
    typoCss,
    /\.katex,\s*\.katex-display\s*\{[^}]*direction:\s*ltr\s*!important;[^}]*unicode-bidi:\s*isolate\s*!important;/
  );
  assert.match(typoCss, /\.katex-display\s*\{[^}]*overflow-x:\s*auto;/);

  // Scoped chatbot prose sets headings -> heading voice, blockquote -> accent voice, academic -> editorial voice
  assert.match(typoCss, /\.ai-chat-prose\s*\{[^}]*font-family:\s*var\(--font-chat\);/);
  assert.match(typoCss, /\.ai-chat-prose--academic\s*\{[^}]*font-family:\s*var\(--font-editorial\);/);
  assert.match(typoCss, /\.ai-chat-prose\s+:where\(blockquote\):not\(\.katex\):not\(\.katex \*\)\s*\{[^}]*font-family:\s*var\(--font-accent\);/);
});

test('src/ contains zero THREE.Clock usages and MiniCcs3DViewer uses THREE.Timer cleanly', () => {
  const srcFiles = collectFiles('src', ['.ts', '.tsx']);
  for (const file of srcFiles) {
    if (file.endsWith('.test.ts')) continue;
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /\bTHREE\.Clock\b|\bnew\s+Clock\b/.test(content),
      false,
      `Found deprecated THREE.Clock usage in ${path.relative(ROOT, file)}`
    );
  }

  const viewer = readFile('src/components/MiniCcs3DViewer.tsx');
  assert.match(viewer, /new\s+THREE\.Timer\(/);
  assert.match(viewer, /timer\.connect\(document\)/);
  assert.match(viewer, /timer\.update\(/);
  assert.match(viewer, /timer\.getDelta\(\)/);
  assert.match(viewer, /timer\.getElapsed\(\)/);
  assert.match(viewer, /timer\.dispose\(\)/);
});

test('PWA font caching excludes .woff2 from precache and vercel.json CSP permits font CDNs', () => {
  const viteConfig = readFile('vite.config.ts');
  const vercelJson = readFile('vercel.json');

  assert.match(viteConfig, /'\*\*\/\*\.woff2'/);
  assert.match(viteConfig, /cacheName:\s*'pv-fonts-cache'/);
  assert.match(viteConfig, /handler:\s*'CacheFirst'/);
  assert.match(viteConfig, /cdn\\\.jsdelivr\\\.net/);

  assert.match(vercelJson, /style-src[^"]*https:\/\/fonts\.googleapis\.com[^"]*https:\/\/cdn\.jsdelivr\.net/);
  assert.match(vercelJson, /font-src[^"]*https:\/\/fonts\.gstatic\.com[^"]*https:\/\/cdn\.jsdelivr\.net/);
});
