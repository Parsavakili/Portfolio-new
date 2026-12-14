import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCommentTree,
  estimateReadingMinutes,
  extractGoogleDriveFileId,
  isSafeExternalMediaUrl,
  normalizePastedMediaUrl,
  resolveBlogCoverImageUrl,
  resolveCloudMediaUrl,
} from './cloudMedia';
import type { BlogComment } from './blogTypes';

test('extractGoogleDriveFileId parses share, open, and uc URLs', () => {
  assert.equal(
    extractGoogleDriveFileId(
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing'
    ),
    '1AbCdEfGhIjKlMnOpQrStUvWxYz'
  );
  assert.equal(
    extractGoogleDriveFileId(
      'https://drive.google.com/open?id=9ZyXwVuTsRqPoNmLkJiHgFeDcBa'
    ),
    '9ZyXwVuTsRqPoNmLkJiHgFeDcBa'
  );
  assert.equal(
    extractGoogleDriveFileId(
      'https://drive.google.com/uc?export=download&id=1t8txXBr-FLQ9uulwsLg1vUMADa1wAZDG'
    ),
    '1t8txXBr-FLQ9uulwsLg1vUMADa1wAZDG'
  );
  assert.equal(extractGoogleDriveFileId('https://example.com/file.mp3'), null);
});

test('resolveCloudMediaUrl converts Google Drive, Dropbox, YouTube, Aparat, and SoundCloud safely', () => {
  const gdrive = resolveCloudMediaUrl(
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing',
    'audio'
  );
  assert.equal(gdrive.safe, true);
  assert.equal(gdrive.provider, 'google-drive');
  assert.equal(
    gdrive.embedUrl,
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview'
  );
  assert.equal(
    gdrive.directStreamUrl,
    '/api/blog/media/gdrive/1AbCdEfGhIjKlMnOpQrStUvWxYz'
  );
  assert.equal(
    gdrive.downloadUrl,
    'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrStUvWxYz'
  );

  const gdriveUc = resolveCloudMediaUrl(
    'https://drive.google.com/uc?export=download&id=1t8txXBr-FLQ9uulwsLg1vUMADa1wAZDG',
    'audio'
  );
  assert.equal(gdriveUc.safe, true);
  assert.equal(gdriveUc.provider, 'google-drive');
  assert.equal(
    gdriveUc.directStreamUrl,
    '/api/blog/media/gdrive/1t8txXBr-FLQ9uulwsLg1vUMADa1wAZDG'
  );

  const dropbox = resolveCloudMediaUrl(
    'https://www.dropbox.com/s/abc123/synthwave-track.mp3?dl=0'
  );
  assert.equal(dropbox.safe, true);
  assert.equal(dropbox.provider, 'dropbox');
  assert.equal(dropbox.inferredKind, 'audio');
  assert.ok(dropbox.directStreamUrl?.startsWith('/api/blog/media/proxy?url='));
  assert.ok(dropbox.fallbackStreamUrl?.includes('raw=1'));

  const yt = resolveCloudMediaUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(yt.provider, 'youtube');
  assert.equal(yt.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

  const aparat = resolveCloudMediaUrl('https://www.aparat.com/v/abc123XYZ');
  assert.equal(aparat.provider, 'aparat');
  assert.equal(
    aparat.embedUrl,
    'https://www.aparat.com/video/video/embed/videohash/abc123XYZ/vt/frame'
  );

  const sc = resolveCloudMediaUrl('https://soundcloud.com/artist/demo-track');
  assert.equal(sc.provider, 'soundcloud');
  assert.equal(sc.inferredKind, 'audio');
  assert.ok(sc.embedUrl?.startsWith('https://w.soundcloud.com/player/?url='));
});

test('isSafeExternalMediaUrl blocks unsafe schemes and resolves Google Drive cover thumbnails', () => {
  assert.equal(isSafeExternalMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalMediaUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeExternalMediaUrl('https://drive.google.com/file/d/1234567890abcd/view'), true);
  assert.equal(isSafeExternalMediaUrl('/assets/aistudio/can-bus-analyzer.jpg'), true);

  assert.equal(
    resolveBlogCoverImageUrl('https://drive.google.com/file/d/1234567890abcd/view'),
    'https://drive.google.com/thumbnail?id=1234567890abcd&sz=w1600'
  );
  assert.equal(resolveBlogCoverImageUrl('javascript:alert(1)'), '');
});

test('resolveCloudMediaUrl handles PHP download.php query-string MP3 links and normalizePastedMediaUrl cleans prefix text', () => {
  const ritmahang =
    'https://www.ritmahang.com/sabk/download.php?file=../file-sabk/mp3/Back+To+Black+Amy+Winehouse.mp3';
  const resolved = resolveCloudMediaUrl(ritmahang);
  assert.equal(resolved.safe, true);
  assert.equal(resolved.provider, 'direct');
  assert.equal(resolved.inferredKind, 'audio');
  assert.equal(
    resolved.directStreamUrl,
    `/api/blog/media/proxy?url=${encodeURIComponent(ritmahang)}`
  );
  assert.equal(resolved.fallbackStreamUrl, ritmahang);
  assert.equal(resolved.downloadUrl, ritmahang);

  assert.equal(
    normalizePastedMediaUrl(`حتی${ritmahang}`),
    ritmahang
  );
  assert.equal(
    normalizePastedMediaUrl(`  "${ritmahang}"  `),
    ritmahang
  );
});

test('buildCommentTree nests member and admin replies and preserves orphan replies', () => {
  const sample: BlogComment[] = [
    {
      id: 'c1',
      postId: 'p1',
      parentId: null,
      authorId: 'u1',
      authorName: 'Sara',
      authorRole: 'member',
      authorVerified: true,
      body: 'Great article!',
      status: 'approved',
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-01T10:00:00Z',
    },
    {
      id: 'c2',
      postId: 'p1',
      parentId: 'c1',
      authorId: 'admin',
      authorName: 'Parsa Vakili',
      authorRole: 'admin',
      authorVerified: true,
      body: 'Thanks Sara!',
      status: 'approved',
      createdAt: '2026-01-01T10:05:00Z',
      updatedAt: '2026-01-01T10:05:00Z',
    },
    {
      id: 'c3',
      postId: 'p1',
      parentId: 'c2',
      authorId: 'u2',
      authorName: 'Reza',
      authorRole: 'member',
      authorVerified: true,
      body: 'Could you also share the schematic?',
      status: 'approved',
      createdAt: '2026-01-01T10:10:00Z',
      updatedAt: '2026-01-01T10:10:00Z',
    },
    {
      id: 'c4',
      postId: 'p1',
      parentId: 'missing-parent',
      authorId: 'u3',
      authorName: 'Nima',
      authorRole: 'member',
      authorVerified: true,
      body: 'Orphan reply still visible.',
      status: 'approved',
      createdAt: '2026-01-01T10:15:00Z',
      updatedAt: '2026-01-01T10:15:00Z',
    },
  ];

  const tree = buildCommentTree(sample);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].id, 'c1');
  assert.equal(tree[0].depth, 0);
  assert.equal(tree[0].replies.length, 1);
  assert.equal(tree[0].replies[0].id, 'c2');
  assert.equal(tree[0].replies[0].depth, 1);
  assert.equal(tree[0].replies[0].replies[0].id, 'c3');
  assert.equal(tree[0].replies[0].replies[0].depth, 2);
  assert.equal(tree[1].id, 'c4');
  assert.equal(estimateReadingMinutes('word '.repeat(400)), 2);
});

test('resolveCloudMediaUrl flags extensionless Drive links for probing and supports Pixeldrain, OneDrive embed, Vimeo, and inline extraction', async () => {
  const { extractInlineMediaUrlsFromText } = await import('./cloudMedia');

  const gdriveLink = resolveCloudMediaUrl(
    'https://drive.google.com/file/d/1t8txXBr-FLQ9uulwsLg1vUMADa1wAZDG/view',
    'link'
  );
  assert.equal(gdriveLink.needsMediaProbe, true);
  assert.equal(gdriveLink.embedUrl, 'https://drive.google.com/file/d/1t8txXBr-FLQ9uulwsLg1vUMADa1wAZDG/preview');

  const pd = resolveCloudMediaUrl('https://pixeldrain.com/u/abc12345', 'audio');
  assert.equal(pd.directStreamUrl, '/api/blog/media/proxy?url=https%3A%2F%2Fpixeldrain.com%2Fapi%2Ffile%2Fabc12345');

  const od = resolveCloudMediaUrl('https://onedrive.live.com/view.aspx?resid=12345!678&authkey=!XYZ');
  assert.equal(od.embedUrl, 'https://onedrive.live.com/embed?resid=12345%21678&authkey=%21XYZ');

  const vim = resolveCloudMediaUrl('https://vimeo.com/76979871');
  assert.equal(vim.embedUrl, 'https://player.vimeo.com/video/76979871');
  assert.equal(vim.needsMediaProbe, false);

  const extracted = extractInlineMediaUrlsFromText(
    'این آهنگ خوب رو گوش بدید https://drive.google.com/file/d/1t8txXBr-FLQ9uulwsLg1vUMADa1wAZDG/view و همچنین https://example.com/about و https://www.ritmahang.com/sabk/download.php?file=song.mp3'
  );
  assert.deepEqual(extracted, [
    'https://drive.google.com/file/d/1t8txXBr-FLQ9uulwsLg1vUMADa1wAZDG/view',
    'https://www.ritmahang.com/sabk/download.php?file=song.mp3',
  ]);
});
