import test from 'node:test';
import assert from 'node:assert/strict';

import {
  adminStore,
  ROLE_PERMISSIONS,
  type AdminRole,
} from './adminStore';
import { offlineSyncEngine } from '../offlineSync';
import { ragStore } from '../rag/ragStore';
import { extensionStore } from '../extensions/extensionStore';
import { feedbackStore } from '../feedback/feedbackStore';

test('Phase 5: AdminStore RBAC & Config Rollback', () => {
  // Test permissions
  assert.equal(ROLE_PERMISSIONS.super_admin.canManageModels, true);
  assert.equal(ROLE_PERMISSIONS.super_admin.canChangeSystemSettings, true);
  assert.equal(ROLE_PERMISSIONS.moderator.canManageModels, false);
  assert.equal(ROLE_PERMISSIONS.moderator.canModerateAndAudit, true);

  // Switch role and test audit log
  adminStore.setActiveRole('editor');
  assert.equal(adminStore.getActiveRole(), 'editor');
  assert.equal(adminStore.hasPermission('canManageModels'), false);
  assert.equal(adminStore.hasPermission('canEditPrompts'), true);

  // Switch back to super_admin
  adminStore.setActiveRole('super_admin');
  assert.equal(adminStore.getActiveRole(), 'super_admin');

  // Test config bump & rollback
  const initialConfig = adminStore.getCurrentConfig();
  const initialVersion = initialConfig.version;

  const updated = adminStore.saveConfig(
    { models: initialConfig.models },
    'Tester',
    'Test version bump'
  );
  assert.equal(updated.version, initialVersion + 1);

  const rolled = adminStore.rollbackConfig(initialVersion, 'Tester');
  assert.ok(rolled);
  assert.equal(rolled.version, initialVersion + 2);
  assert.ok(rolled.note.includes(`v${initialVersion}`));
});

test('Phase 5: OfflineSyncEngine draft and queue management', async () => {
  const sessionId = 'test-session-phase5';

  // Test draft save & get
  offlineSyncEngine.saveDraft(sessionId, 'Unsent message draft for cuOpt');
  assert.equal(
    offlineSyncEngine.getDraft(sessionId),
    'Unsent message draft for cuOpt'
  );

  offlineSyncEngine.clearDraft(sessionId);
  assert.equal(offlineSyncEngine.getDraft(sessionId), '');

  // Test message queue
  offlineSyncEngine.clearQueue();
  const queued = offlineSyncEngine.enqueueMessage(
    sessionId,
    'Please optimize logistics matrix'
  );
  assert.ok(queued.id);
  assert.equal(offlineSyncEngine.getQueue().length, 1);

  // Test simulated flush
  let sentText = '';
  const flushed = await offlineSyncEngine.flushQueue(async (msg) => {
    sentText = msg.text;
    return true;
  });

  assert.equal(flushed, 1);
  assert.equal(sentText, 'Please optimize logistics matrix');
  assert.equal(offlineSyncEngine.getQueue().length, 0);
});

test('Phase 5: RagStore document chunking & BM25 retrieval', () => {
  const doc = ragStore.addDocument(
    'NVIDIA cuOpt Routing Guide',
    'NVIDIA cuOpt solves vehicle routing problems (VRP) and mixed-integer linear programming (MILP) using GPU acceleration. It computes optimal vehicle routes in milliseconds.',
    'manual'
  );

  assert.ok(doc.id);
  assert.ok(doc.totalChunks >= 1);

  // Test crawl ingestion
  const crawledDoc = ragStore.importCrawledPage(
    'https://docs.nvidia.com/cuopt/latest',
    'cuOpt Docs Online',
    'GPU-accelerated solver delivering real-time route optimization and fleet scheduling.'
  );
  assert.equal(crawledDoc.sourceType, 'crawled_url');

  // Test search retrieval
  const results = ragStore.search('vehicle routing GPU', 3);
  assert.ok(results.length > 0);
  assert.ok(results[0].score > 0);
  assert.ok(
    results[0].documentTitle.includes('cuOpt') ||
      results[0].chunk.content.includes('GPU')
  );
});

test('Phase 5: ExtensionStore custom assistants & connectors', () => {
  const customAsst = {
    id: 'asst-test-01',
    name: 'Quantum Physicist',
    nameFa: 'متخصص فیزیک کوانتوم',
    avatarIcon: 'Cpu',
    systemPrompt: 'You specialize in quantum computing simulations.',
    defaultModelId: 'nemotron-ultra-550b',
    temperature: 0.1,
    tags: ['Physics', 'Quantum'],
  };

  extensionStore.saveAssistant(customAsst);
  const assistants = extensionStore.getAssistants();
  assert.ok(assistants.some((a) => a.id === 'asst-test-01'));

  // Preferences & educational toggles
  extensionStore.updatePreferences({
    tutorModeEnabled: true,
    practiceModeEnabled: true,
    citationVerifierEnabled: true,
  });
  const prefs = extensionStore.getPreferences();
  assert.equal(prefs.tutorModeEnabled, true);
  assert.equal(prefs.practiceModeEnabled, true);
  assert.equal(prefs.citationVerifierEnabled, true);

  // Connector toggles
  extensionStore.toggleConnector('google_drive', true, 'parsa@test.com');
  const conn = extensionStore.getConnectors().find((c) => c.id === 'google_drive');
  assert.equal(conn?.connected, true);
  assert.equal(conn?.connectedAccount, 'parsa@test.com');
});

test('Phase 5: FeedbackStore ratings & moderation queue', () => {
  const entry = feedbackStore.submitFeedback('msg-101', 'up', ['Accurate & Fact-Checked'], 'Super fast!');
  assert.ok(entry.id);
  assert.equal(entry.rating, 'up');
  assert.equal(entry.tags[0], 'Accurate & Fact-Checked');

  const list = feedbackStore.getFeedbackList();
  assert.ok(list.length > 0);

  // Test moderation queue status transition
  const queue = feedbackStore.getModerationQueue();
  assert.ok(queue.length > 0);
  const firstItem = queue[0];
  feedbackStore.updateQueueItemStatus(firstItem.id, 'approved', 'SUPER_ADMIN');

  const updatedQueue = feedbackStore.getModerationQueue();
  const updatedItem = updatedQueue.find((q) => q.id === firstItem.id);
  assert.equal(updatedItem?.status, 'approved');
  assert.equal(updatedItem?.reviewedBy, 'SUPER_ADMIN');
});
