import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_SETTINGS_CATALOG,
  type AdminTabId,
  searchAdminSettings,
} from './adminSearchCatalog';

const VALID_ADMIN_TABS: ReadonlySet<AdminTabId> = new Set([
  'profile',
  'navigation',
  'contact',
  'appearance',
  'scene3d',
  'sections',
  'seo',
  'ai_assistant',
  'security',
  'backup',
  'cms_projects',
  'cms_experience',
  'cms_credentials',
  'cms_skills_edu',
  'cms_kpis_reviews',
  'cms_custom',
  'messages',
  'guestbook',
  'shop_analytics',
  'shop_products',
  'shop_orders',
  'shop_customers',
  'shop_behavior',
  'shop_alerts',
  'blog',
  'ai_studio',
  'site_health_tree',
  'traffic_capacity',
  'model_discovery',
]);

test('ADMIN_SETTINGS_CATALOG entries have unique IDs, bilingual labels, and valid tab targets', () => {
  const seen = new Set<string>();
  for (const entry of ADMIN_SETTINGS_CATALOG) {
    assert.equal(seen.has(entry.id), false, `Duplicate catalog id: ${entry.id}`);
    seen.add(entry.id);
    assert.ok(VALID_ADMIN_TABS.has(entry.tab), `Invalid tab target: ${entry.tab}`);
    assert.ok(entry.labelEn.trim().length > 0);
    assert.ok(entry.labelFa.trim().length > 0);
    assert.ok(entry.keywords.length >= 3);
  }
});

test('searchAdminSettings finds controls in both English and Persian queries', () => {
  assert.deepEqual(searchAdminSettings('   '), []);

  const orbitResults = searchAdminSettings('orbit');
  assert.ok(orbitResults.some((r) => r.tab === 'scene3d'));

  const persianPlanetResults = searchAdminSettings('سیاره');
  assert.ok(persianPlanetResults.some((r) => r.tab === 'scene3d'));

  const fontResults = searchAdminSettings('فونت');
  assert.ok(fontResults.some((r) => r.tab === 'appearance'));

  const maintenanceResults = searchAdminSettings('تعمیرات');
  assert.ok(maintenanceResults.some((r) => r.tab === 'seo'));

  const shopResults = searchAdminSettings('ارز فروشگاه');
  assert.ok(shopResults.some((r) => r.tab === 'shop_behavior'));

  const whatsappResults = searchAdminSettings('واتساپ');
  assert.ok(whatsappResults.some((r) => r.tab === 'contact'));

  const aiResults = searchAdminSettings('جمنای');
  assert.ok(aiResults.some((r) => r.tab === 'ai_assistant'));
});

test('searchAdminSettings enforces multi-token matching and limit', () => {
  const multi = searchAdminSettings('liquid wave');
  assert.ok(multi.length >= 1);
  assert.equal(multi[0].id, 'liquid-wave-effects');

  const noMatch = searchAdminSettings('nonexistent_xyz_control');
  assert.equal(noMatch.length, 0);

  const limited = searchAdminSettings('a', 3);
  assert.ok(limited.length <= 3);
});
