import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('AdminTabRegistry lazy-loads heavy tabs inside a Suspense boundary', () => {
  const src = readProjectFile('src/components/admin/panel/AdminTabRegistry.tsx');
  assert.match(src, /<Suspense\s+fallback=/);
  for (const name of [
    'SiteHealthTreePanel',
    'AdminTrafficCapacityTab',
    'AdminDiscoveryPanel',
    'AiAdminDashboard',
    'CmsCollectionManager',
    'BlogAdminManager',
    'ShopAdminManager',
    'OrdersAdminManager',
  ]) {
    assert.match(src, new RegExp(`const\\s+${name}\\s*=\\s*lazy\\(`));
  }
});

test('useAdminPanelController defers collection loads until relevant tabs are opened', () => {
  const src = readProjectFile('src/components/admin/panel/useAdminPanelController.ts');
  assert.match(src, /loadedCollectionsRef/);
  assert.match(src, /tab === 'guestbook'/);
  assert.match(src, /tab === 'messages'/);
  assert.match(src, /tab === 'blog'/);
});

test('Admin chrome and navigation components are memoized with React.memo', () => {
  const chrome = readProjectFile('src/components/admin/panel/AdminPanelChrome.tsx');
  const nav = readProjectFile('src/components/admin/panel/AdminNavigationShell.tsx');
  assert.match(chrome, /AdminPanelHeader[\s\S]*?React\.memo/);
  assert.match(chrome, /AdminStickyFooter[\s\S]*?React\.memo/);
  assert.match(nav, /AdminDesktopSidebar[\s\S]*?React\.memo/);
  assert.match(nav, /AdminMobileNavigation[\s\S]*?React\.memo/);
});

test('Admin polling hooks guard hidden tabs, abort in-flight fetches, and default Health Tree to explorer view', () => {
  const traffic = readProjectFile('src/components/admin/traffic/AdminTrafficCapacityTab.tsx');
  const health = readProjectFile('src/components/admin/health-tree/useSiteHealthTree.ts');
  assert.match(traffic, /visibilityState === 'hidden'/);
  assert.match(traffic, /new AbortController\(\)/);
  assert.match(health, /visibilityState === 'hidden'/);
  assert.match(health, /useState<HealthTreeViewMode>\('explorer'\)/);
  assert.match(health, /refresh:\s*true/);
});
