import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectDefaultExpandedIds,
  filterHealthTree,
  pickFirstIssueNodeId,
} from './treeHelpers';
import { worstHealthStatus, type HealthTreeNode } from './types';

function mkTree(): HealthTreeNode {
  return {
    id: 'platform-root',
    labelEn: 'Root',
    labelFa: 'ریشه',
    branch: 'root',
    status: 'error',
    latencyMs: null,
    summaryEn: 'root summary',
    summaryFa: 'خلاصه ریشه',
    children: [
      {
        id: 'healthy-branch',
        labelEn: 'Healthy Branch',
        labelFa: 'شاخه سالم',
        branch: 'vercel',
        status: 'healthy',
        latencyMs: 10,
        summaryEn: 'all ok',
        summaryFa: 'همه سالم',
        children: [
          {
            id: 'leaf-ok',
            labelEn: 'Vercel Runtime',
            labelFa: 'زمان‌اجرای ورسل',
            branch: 'vercel',
            status: 'healthy',
            latencyMs: 5,
            summaryEn: 'ok',
            summaryFa: 'سالم',
          },
          {
            id: 'leaf-unset',
            labelEn: 'Optional Cloudflare',
            labelFa: 'کلودفلر اختیاری',
            branch: 'render',
            status: 'unconfigured',
            latencyMs: null,
            summaryEn: 'not configured',
            summaryFa: 'تنظیم‌نشده',
          },
        ],
      },
      {
        id: 'render-branch',
        labelEn: 'Render Backend',
        labelFa: 'سرور رندر',
        branch: 'render',
        status: 'error',
        latencyMs: 42,
        summaryEn: 'provider error',
        summaryFa: 'خطای ارائه‌دهنده',
        children: [
          {
            id: 'model-nested-group',
            labelEn: 'Model Catalog',
            labelFa: 'کاتالوگ مدل',
            branch: 'render',
            status: 'error',
            latencyMs: null,
            summaryEn: '1 failure',
            summaryFa: '۱ خطا',
            children: [
              {
                id: 'model:broken',
                labelEn: 'Broken Model',
                labelFa: 'مدل خراب',
                branch: 'render',
                status: 'error',
                latencyMs: 99,
                summaryEn: 'HTTP 401 unauthorized',
                summaryFa: 'خطای ۴۰۱',
                causeEn: 'Invalid API key',
              },
            ],
          },
        ],
      },
    ],
  };
}

test('worstHealthStatus ignores unconfigured unless all statuses are unconfigured', () => {
  assert.equal(worstHealthStatus(['healthy', 'unconfigured']), 'healthy');
  assert.equal(worstHealthStatus(['unconfigured', 'unconfigured']), 'unconfigured');
  assert.equal(worstHealthStatus(['unconfigured', 'warning', 'healthy']), 'warning');
  assert.equal(worstHealthStatus(['unconfigured', 'error', 'healthy']), 'error');
});

test('filterHealthTree preserves ancestors for status filters and search queries', () => {
  const root = mkTree();

  const issues = filterHealthTree(root, 'issues', '');
  assert.ok(issues);
  assert.deepEqual(
    issues.children?.map((c) => c.id),
    ['render-branch']
  );
  assert.equal(issues.children?.[0]?.children?.[0]?.children?.[0]?.id, 'model:broken');

  const unset = filterHealthTree(root, 'unconfigured', '');
  assert.ok(unset);
  assert.deepEqual(
    unset.children?.map((c) => c.id),
    ['healthy-branch']
  );
  assert.deepEqual(
    unset.children?.[0]?.children?.map((c) => c.id),
    ['leaf-unset']
  );

  const searched = filterHealthTree(root, 'all', '401');
  assert.ok(searched);
  assert.deepEqual(
    searched.children?.map((c) => c.id),
    ['render-branch']
  );
  assert.equal(searched.children?.[0]?.children?.[0]?.children?.[0]?.id, 'model:broken');

  const empty = filterHealthTree(root, 'all', 'does-not-exist-xyz');
  assert.equal(empty, null);
});

test('collectDefaultExpandedIds auto-expands paths to issues while keeping healthy branches collapsed', () => {
  const expanded = collectDefaultExpandedIds(mkTree());
  assert.equal(expanded.has('platform-root'), true);
  assert.equal(expanded.has('render-branch'), true);
  assert.equal(expanded.has('model-nested-group'), true);
  assert.equal(expanded.has('healthy-branch'), false);
});

test('pickFirstIssueNodeId prioritizes error nodes before warnings and root', () => {
  assert.equal(pickFirstIssueNodeId(mkTree()), 'model:broken');
});
