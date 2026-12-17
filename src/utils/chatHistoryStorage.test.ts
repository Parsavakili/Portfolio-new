import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearUserSessions,
  createNewSession,
  formatRelativeTimeFa,
  generateSessionTitle,
  getChatStorageKey,
  loadUserSessions,
  sanitizeMessagesForStorage,
  saveUserSessions,
  sortSessionsByRecent,
  type ChatSession,
} from './chatHistoryStorage';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    get size() {
      return store.size;
    },
  };
}

test('chatHistoryStorage isolates per-user keys and never writes for empty guest userId', () => {
  const localStorage = createMemoryStorage();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = { localStorage };

  try {
    assert.equal(getChatStorageKey('Alice@Example.com'), 'chat_history_alice@example.com');

    const s1 = createNewSession('خوش آمدید');
    s1.messages.push({ id: 'u1', role: 'user', text: 'سلام دنیا' });

    // Guest (empty userId) must never touch storage
    saveUserSessions('', [s1]);
    assert.equal(localStorage.size, 0);
    assert.deepEqual(loadUserSessions(''), []);

    // Registered users are strictly isolated
    saveUserSessions('user-a', [s1]);
    assert.equal(localStorage.size, 1);
    assert.equal(loadUserSessions('user-a').length, 1);
    assert.equal(loadUserSessions('user-b').length, 0);

    clearUserSessions('user-a');
    assert.equal(loadUserSessions('user-a').length, 0);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window: unknown }).window = prevWindow;
    }
  }
});

test('sanitizeMessagesForStorage strips refinedPrompt, base64 previewUrl, and transient errors while keeping intent and attachment metadata', () => {
  const cleaned = sanitizeMessagesForStorage([
    { id: 'welcome', role: 'assistant', text: 'سلام' },
    {
      id: 'u1',
      role: 'user',
      text: 'مقایسه STM32 و ESP32',
      attachments: [
        {
          id: 'att-1',
          kind: 'image',
          name: 'board.png',
          mimeType: 'image/png',
          size: 42000,
          previewUrl: 'data:image/png;base64,HUGE_BASE64_PAYLOAD',
        },
      ],
    },
    {
      id: 'a1',
      role: 'assistant',
      text: 'پاسخ فنی کامل',
      intent: 'comparison',
      refinedPrompt: 'VERY LONG INTERNAL STAGE-1 PROMPT PAYLOAD',
    },
    {
      id: 'e1',
      role: 'assistant',
      text: 'خطای شبکه',
      isError: true,
    },
  ]);

  assert.equal(cleaned.length, 3);
  assert.equal(cleaned[1].attachments?.length, 1);
  assert.equal(cleaned[1].attachments?.[0].name, 'board.png');
  assert.equal('previewUrl' in (cleaned[1].attachments?.[0] ?? {}), false);
  assert.equal(cleaned[2].intent, 'comparison');
  assert.equal('refinedPrompt' in cleaned[2], false);
  assert.equal(cleaned.some((m) => m.id === 'e1'), false);
});

test('session sanitization retains resumable orchestration job identifiers and status', () => {
  const [saved] = sanitizeMessagesForStorage([
    { id: 'u', role: 'user', text: 'Continue the paper draft' },
    {
      id: 'a',
      role: 'assistant',
      text: 'Draft checkpoint',
      orchestrationData: {
        mode: 'academic-writer',
        jobId: 'paper_checkpoint_1',
        canResume: true,
        stoppedByUser: true,
        academicSections: [],
      },
    },
  ]).slice(1);
  assert.equal(saved.orchestrationData?.jobId, 'paper_checkpoint_1');
  assert.equal(saved.orchestrationData?.canResume, true);
  assert.equal(saved.orchestrationData?.stoppedByUser, true);
});

test('generateSessionTitle trims to 40 chars and normalizes whitespace', () => {
  assert.equal(generateSessionTitle('   '), 'گفتگوی جدید');
  assert.equal(generateSessionTitle('کد    آردوینو\nبرای   سنسور'), 'کد آردوینو برای سنسور');
  const longText = 'یک سوال بسیار طولانی درباره طراحی مدارهای الکترونیکی و میکروکنترلرها در صنعت';
  const title = generateSessionTitle(longText);
  assert.equal(title.endsWith('…'), true);
  assert.ok(title.length <= 41);
});

test('sortSessionsByRecent orders sessions by updatedAt descending', () => {
  const base: ChatSession[] = [
    { id: 'old', title: 'قدیمی', createdAt: 100, updatedAt: 100, messages: [] },
    { id: 'new', title: 'جدید', createdAt: 100, updatedAt: 500, messages: [] },
    { id: 'mid', title: 'میانه', createdAt: 100, updatedAt: 300, messages: [] },
  ];
  const sorted = sortSessionsByRecent(base);
  assert.deepEqual(
    sorted.map((s) => s.id),
    ['new', 'mid', 'old']
  );
});

test('formatRelativeTimeFa formats Persian relative times accurately', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTimeFa(now - 20_000, now), 'هم‌اکنون');
  assert.equal(formatRelativeTimeFa(now - 5 * 60_000, now), '۵ دقیقه پیش');
  assert.equal(formatRelativeTimeFa(now - 3 * 3_600_000, now), '۳ ساعت پیش');
  assert.equal(formatRelativeTimeFa(now - 24 * 3_600_000, now), 'دیروز');
  assert.equal(formatRelativeTimeFa(now - 4 * 24 * 3_600_000, now), '۴ روز پیش');
});
