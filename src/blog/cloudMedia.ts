import type {
  BlogCategoryId,
  BlogComment,
  BlogCommentNode,
  BlogMediaKind,
  CloudDriveProvider,
} from './blogTypes';

export interface ResolvedCloudMedia {
  safe: boolean;
  provider: CloudDriveProvider;
  providerLabelEn: string;
  providerLabelFa: string;
  inferredKind: BlogMediaKind;
  needsMediaProbe: boolean;
  originalUrl: string;
  embedUrl?: string;
  directStreamUrl?: string;
  fallbackStreamUrl?: string;
  thumbnailUrl?: string;
  downloadUrl?: string;
}

const AUDIO_EXT_RE = /\.(mp3|wav|ogg|m4a|flac|aac|opus)(?:[?&#"'\s]|$)/i;
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv)(?:[?&#"'\s]|$)/i;
const IMAGE_EXT_RE = /\.(jpg|jpeg|png|webp|avif|gif|svg)(?:[?&#"'\s]|$)/i;
const DOC_EXT_RE = /\.(pdf|zip|rar|7z|doc|docx|ppt|pptx|xls|xlsx|txt|epub)(?:[?&#"'\s]|$)/i;

/**
 * Cleans accidental surrounding text, quotes, or zero-width characters when an
 * admin pastes a URL (e.g. `حتیhttps://example.com/song.mp3` or `"https://..."`).
 */
export function normalizePastedMediaUrl(raw: string): string {
  const cleaned = raw.replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('/assets/')) return cleaned;
  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned.replace(/[)"'\]،؛.,!?]+$/g, '').trim();
  }
  const embedded = cleaned.match(/https?:\/\/\S+/i);
  if (embedded?.[0]) {
    return embedded[0].replace(/[)"'\]،؛.,!?]+$/g, '').trim();
  }
  return cleaned;
}

function buildMediaProxyUrl(targetUrl: string): string {
  return `/api/blog/media/proxy?url=${encodeURIComponent(targetUrl)}`;
}

export function isSafeExternalMediaUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  if (trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase();
    if (
      host !== 'drive.google.com' &&
      host !== 'docs.google.com' &&
      host !== 'drive.usercontent.google.com'
    ) {
      return null;
    }
    const fileMatch = u.pathname.match(/\/(?:file|document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]{10,})/);
    if (fileMatch?.[1]) return fileMatch[1];
    const queryId = u.searchParams.get('id');
    if (queryId && /^[a-zA-Z0-9_-]{10,}$/.test(queryId)) return queryId;
    return null;
  } catch {
    return null;
  }
}

function extractYouTubeId(u: URL): string | null {
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = u.pathname.split('/').filter(Boolean)[0];
    return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const v = u.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
    const match = u.pathname.match(/\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{6,20})/);
    if (match?.[1]) return match[1];
  }
  return null;
}

function extractVimeoId(u: URL): string | null {
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null;
  const match = u.pathname.match(/(?:\/video)?\/(\d{5,15})(?:$|[/?#])/);
  return match?.[1] ?? null;
}

function extractAparatId(u: URL): string | null {
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'aparat.com') return null;
  const match = u.pathname.match(/\/v\/([a-zA-Z0-9_-]{4,24})/);
  return match?.[1] ?? null;
}

function extractSpotifyEmbedUrl(u: URL): string | null {
  const host = u.hostname.toLowerCase();
  if (host !== 'open.spotify.com') return null;
  const match = u.pathname.match(/^\/(track|album|playlist|episode|show)\/([a-zA-Z0-9]+)/);
  if (!match) return null;
  return `https://open.spotify.com/embed/${match[1]}/${match[2]}`;
}

function buildOneDriveEmbedUrl(u: URL, rawTrimmed: string): string | undefined {
  if (u.pathname.includes('/embed') || u.searchParams.has('embed')) {
    return rawTrimmed;
  }
  const host = u.hostname.toLowerCase();
  if (host === 'onedrive.live.com') {
    const resid = u.searchParams.get('resid') || u.searchParams.get('id');
    const authkey = u.searchParams.get('authkey');
    if (resid) {
      const embed = new URL('https://onedrive.live.com/embed');
      embed.searchParams.set('resid', resid);
      if (authkey) embed.searchParams.set('authkey', authkey);
      return embed.toString();
    }
  }
  return undefined;
}

export function resolveCloudMediaUrl(
  rawUrl: string,
  preferredKind?: BlogMediaKind
): ResolvedCloudMedia {
  const trimmed = normalizePastedMediaUrl(rawUrl);
  if (!isSafeExternalMediaUrl(trimmed)) {
    return {
      safe: false,
      provider: 'direct',
      providerLabelEn: 'Invalid URL',
      providerLabelFa: 'لینک نامعتبر',
      inferredKind: preferredKind ?? 'link',
      needsMediaProbe: false,
      originalUrl: trimmed,
    };
  }

  if (trimmed.startsWith('/assets/')) {
    const inferred: BlogMediaKind = AUDIO_EXT_RE.test(trimmed)
      ? 'audio'
      : VIDEO_EXT_RE.test(trimmed)
        ? 'video'
        : IMAGE_EXT_RE.test(trimmed)
          ? 'image'
          : 'document';
    return {
      safe: true,
      provider: 'direct',
      providerLabelEn: 'Local Asset',
      providerLabelFa: 'فایل داخلی',
      inferredKind: preferredKind ?? inferred,
      needsMediaProbe: false,
      originalUrl: trimmed,
      directStreamUrl: trimmed,
      thumbnailUrl: inferred === 'image' ? trimmed : undefined,
      downloadUrl: trimmed,
    };
  }

  const u = new URL(trimmed);
  const host = u.hostname.toLowerCase();

  // 1. Google Drive (zero server storage — Range-capable proxy stream for audio/video + preview fallback)
  const gdriveId = extractGoogleDriveFileId(trimmed);
  if (gdriveId) {
    const isGoogleWorkspaceDoc =
      host === 'docs.google.com' ||
      /\/(?:document|presentation|spreadsheets)\/d\//.test(u.pathname);
    const inferredKind: BlogMediaKind =
      preferredKind ?? (isGoogleWorkspaceDoc ? 'document' : 'document');
    const needsProbe =
      !isGoogleWorkspaceDoc &&
      (!preferredKind || preferredKind === 'document' || preferredKind === 'link');
    return {
      safe: true,
      provider: 'google-drive',
      providerLabelEn: 'Google Drive',
      providerLabelFa: 'گوگل درایو',
      inferredKind,
      needsMediaProbe: needsProbe,
      originalUrl: trimmed,
      embedUrl: isGoogleWorkspaceDoc
        ? trimmed.replace(/\/edit.*$/, '/preview')
        : `https://drive.google.com/file/d/${gdriveId}/preview`,
      thumbnailUrl: `https://drive.google.com/thumbnail?id=${gdriveId}&sz=w1600`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${gdriveId}`,
      directStreamUrl:
        inferredKind === 'image'
          ? `https://drive.google.com/thumbnail?id=${gdriveId}&sz=w1600`
          : inferredKind === 'audio' || inferredKind === 'video'
            ? `/api/blog/media/gdrive/${encodeURIComponent(gdriveId)}`
            : undefined,
    };
  }

  // 2. Dropbox (?dl=0 -> ?raw=1, routed via inline-MIME proxy for audio/video with direct fallback)
  if (host === 'dropbox.com' || host.endsWith('.dropbox.com') || host === 'dl.dropboxusercontent.com') {
    const rawCopy = new URL(u.toString());
    rawCopy.searchParams.delete('dl');
    rawCopy.searchParams.set('raw', '1');
    const dlCopy = new URL(u.toString());
    dlCopy.searchParams.delete('raw');
    dlCopy.searchParams.set('dl', '1');
    const pathLower = `${u.pathname} ${decodeURIComponentSafe(u.search)}`.toLowerCase();
    const inferred: BlogMediaKind = AUDIO_EXT_RE.test(pathLower)
      ? 'audio'
      : VIDEO_EXT_RE.test(pathLower)
        ? 'video'
        : IMAGE_EXT_RE.test(pathLower)
          ? 'image'
          : 'document';
    const hasKnownAvExt = inferred === 'audio' || inferred === 'video' || inferred === 'image';
    const finalKind =
      preferredKind && (preferredKind !== 'document' && preferredKind !== 'link')
        ? preferredKind
        : hasKnownAvExt
          ? inferred
          : preferredKind ?? inferred;
    const rawUrlStr = rawCopy.toString();
    const isAv = finalKind === 'audio' || finalKind === 'video';
    return {
      safe: true,
      provider: 'dropbox',
      providerLabelEn: 'Dropbox',
      providerLabelFa: 'دراپ‌باکس',
      inferredKind: finalKind,
      needsMediaProbe: !hasKnownAvExt && (finalKind === 'document' || finalKind === 'link'),
      originalUrl: trimmed,
      directStreamUrl: isAv ? buildMediaProxyUrl(rawUrlStr) : rawUrlStr,
      fallbackStreamUrl: isAv ? rawUrlStr : undefined,
      thumbnailUrl: finalKind === 'image' ? rawUrlStr : undefined,
      downloadUrl: dlCopy.toString(),
    };
  }

  // 3. OneDrive / SharePoint
  if (
    host === '1drv.ms' ||
    host === 'onedrive.live.com' ||
    host.endsWith('.sharepoint.com')
  ) {
    const embedUrl = buildOneDriveEmbedUrl(u, trimmed);
    const finalKind = preferredKind ?? 'document';
    const isAv = finalKind === 'audio' || finalKind === 'video';
    return {
      safe: true,
      provider: 'onedrive',
      providerLabelEn: 'OneDrive',
      providerLabelFa: 'وان‌درایو',
      inferredKind: finalKind,
      needsMediaProbe: finalKind === 'document' || finalKind === 'link',
      originalUrl: trimmed,
      embedUrl,
      directStreamUrl: isAv ? buildMediaProxyUrl(trimmed) : undefined,
      downloadUrl: trimmed,
    };
  }

  // 4. YouTube (privacy-enhanced nocookie embed)
  const ytId = extractYouTubeId(u);
  if (ytId) {
    return {
      safe: true,
      provider: 'youtube',
      providerLabelEn: 'YouTube',
      providerLabelFa: 'یوتیوب',
      inferredKind: preferredKind && preferredKind !== 'link' && preferredKind !== 'document' ? preferredKind : 'video',
      needsMediaProbe: false,
      originalUrl: trimmed,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
    };
  }

  // 5. Aparat
  const aparatId = extractAparatId(u);
  if (aparatId) {
    return {
      safe: true,
      provider: 'aparat',
      providerLabelEn: 'Aparat',
      providerLabelFa: 'آپارات',
      inferredKind: preferredKind && preferredKind !== 'link' && preferredKind !== 'document' ? preferredKind : 'video',
      needsMediaProbe: false,
      originalUrl: trimmed,
      embedUrl: `https://www.aparat.com/video/video/embed/videohash/${aparatId}/vt/frame`,
    };
  }

  // 6. Vimeo
  const vimeoId = extractVimeoId(u);
  if (vimeoId) {
    return {
      safe: true,
      provider: 'direct',
      providerLabelEn: 'Vimeo',
      providerLabelFa: 'ویمئو',
      inferredKind: 'video',
      needsMediaProbe: false,
      originalUrl: trimmed,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
    };
  }

  // 7. SoundCloud
  if (host === 'soundcloud.com' || host.endsWith('.soundcloud.com')) {
    return {
      safe: true,
      provider: 'soundcloud',
      providerLabelEn: 'SoundCloud',
      providerLabelFa: 'ساندکلود',
      inferredKind: 'audio',
      needsMediaProbe: false,
      originalUrl: trimmed,
      embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(
        trimmed
      )}&color=%2310b981&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`,
    };
  }

  // 8. Spotify
  const spotifyEmbed = extractSpotifyEmbedUrl(u);
  if (spotifyEmbed) {
    return {
      safe: true,
      provider: 'spotify',
      providerLabelEn: 'Spotify',
      providerLabelFa: 'اسپاتیفای',
      inferredKind: 'audio',
      needsMediaProbe: false,
      originalUrl: trimmed,
      embedUrl: spotifyEmbed,
    };
  }

  // 9. Pixeldrain (convert /u/:id -> /api/file/:id for direct streaming & auto-probe)
  if (host === 'pixeldrain.com' || host === 'www.pixeldrain.com') {
    const m = u.pathname.match(/^\/u\/([a-zA-Z0-9_-]{4,32})/);
    const apiFileUrl = m?.[1] ? `https://pixeldrain.com/api/file/${m[1]}` : trimmed;
    const finalKind = preferredKind ?? 'document';
    const isAv = finalKind === 'audio' || finalKind === 'video';
    return {
      safe: true,
      provider: 'direct',
      providerLabelEn: 'Pixeldrain Cloud',
      providerLabelFa: 'پیکسل‌درین',
      inferredKind: finalKind,
      needsMediaProbe: finalKind === 'document' || finalKind === 'link',
      originalUrl: trimmed,
      directStreamUrl: isAv ? buildMediaProxyUrl(apiFileUrl) : apiFileUrl,
      fallbackStreamUrl: isAv ? apiFileUrl : undefined,
      thumbnailUrl: finalKind === 'image' ? apiFileUrl : undefined,
      downloadUrl: apiFileUrl,
    };
  }

  // 10. MEGA
  if (host === 'mega.nz' || host === 'mega.co.nz') {
    return {
      safe: true,
      provider: 'mega',
      providerLabelEn: 'MEGA Cloud',
      providerLabelFa: 'مگا درایو',
      inferredKind: preferredKind ?? 'document',
      needsMediaProbe: false,
      originalUrl: trimmed,
      downloadUrl: trimmed,
    };
  }

  // 11. Direct Cloud / CDN / download-script file URL
  const inspectTarget = `${u.pathname} ${decodeURIComponentSafe(u.search)}`;
  const inferred: BlogMediaKind = AUDIO_EXT_RE.test(inspectTarget)
    ? 'audio'
    : VIDEO_EXT_RE.test(inspectTarget)
      ? 'video'
      : IMAGE_EXT_RE.test(inspectTarget)
        ? 'image'
        : DOC_EXT_RE.test(inspectTarget)
          ? 'document'
          : 'link';

  const hasExplicitExtKind = inferred === 'audio' || inferred === 'video' || inferred === 'image';
  const finalKind =
    preferredKind && (preferredKind !== 'link' && preferredKind !== 'document')
      ? preferredKind
      : hasExplicitExtKind
        ? inferred
        : preferredKind ?? inferred;
  const isAv = finalKind === 'audio' || finalKind === 'video';
  const isExplicitArchiveOrDoc = DOC_EXT_RE.test(inspectTarget) && !/\.(pdf)(?:[?&#"'\s]|$)/i.test(inspectTarget);
  return {
    safe: true,
    provider: 'direct',
    providerLabelEn: 'Direct Media Link',
    providerLabelFa: 'لینک مستقیم رسانه',
    inferredKind: finalKind,
    needsMediaProbe: !hasExplicitExtKind && !isExplicitArchiveOrDoc && (finalKind === 'link' || finalKind === 'document'),
    originalUrl: trimmed,
    directStreamUrl: isAv
      ? buildMediaProxyUrl(trimmed)
      : finalKind === 'image'
        ? trimmed
        : undefined,
    fallbackStreamUrl: isAv ? trimmed : undefined,
    thumbnailUrl: finalKind === 'image' ? trimmed : undefined,
    downloadUrl: trimmed,
  };
}

/**
 * Extracts cloud drive & playable media URLs pasted inline inside a blog post's
 * body text so they automatically render inside the interactive media player.
 */
export function extractInlineMediaUrlsFromText(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s<>"'`)\]]+/gi);
  if (!matches) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of matches) {
    const cleaned = normalizePastedMediaUrl(raw);
    if (!cleaned || !isSafeExternalMediaUrl(cleaned) || seen.has(cleaned)) continue;
    try {
      const u = new URL(cleaned);
      const host = u.hostname.toLowerCase();
      const target = `${u.pathname} ${decodeURIComponentSafe(u.search)}`;
      const isCloudOrMedia =
        host === 'drive.google.com' ||
        host === 'docs.google.com' ||
        host === 'drive.usercontent.google.com' ||
        host === 'dropbox.com' ||
        host.endsWith('.dropbox.com') ||
        host === 'dl.dropboxusercontent.com' ||
        host === '1drv.ms' ||
        host === 'onedrive.live.com' ||
        host.endsWith('.sharepoint.com') ||
        host === 'pixeldrain.com' ||
        host === 'www.pixeldrain.com' ||
        host === 'soundcloud.com' ||
        host.endsWith('.soundcloud.com') ||
        host === 'open.spotify.com' ||
        host === 'youtu.be' ||
        host === 'youtube.com' ||
        host === 'www.youtube.com' ||
        host === 'm.youtube.com' ||
        host === 'aparat.com' ||
        host === 'www.aparat.com' ||
        host === 'vimeo.com' ||
        host === 'www.vimeo.com' ||
        AUDIO_EXT_RE.test(target) ||
        VIDEO_EXT_RE.test(target);
      if (isCloudOrMedia) {
        seen.add(cleaned);
        out.push(cleaned);
      }
    } catch {
      // ignore invalid URL
    }
  }
  return out.slice(0, 8);
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

/**
 * Resolves a cover image URL: converts Google Drive / Dropbox share links into
 * lightweight direct image URLs while preserving safe local `/assets/` and HTTPS URLs.
 */
export function resolveBlogCoverImageUrl(rawUrl: string): string {
  const trimmed = normalizePastedMediaUrl(rawUrl);
  if (!trimmed) return '';
  if (!isSafeExternalMediaUrl(trimmed)) return '';
  const resolved = resolveCloudMediaUrl(trimmed, 'image');
  return resolved.thumbnailUrl || resolved.directStreamUrl || trimmed;
}

export function estimateReadingMinutes(content: string): number {
  const words = content
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

export const BLOG_CATEGORY_META: Record<
  BlogCategoryId,
  { labelEn: string; labelFa: string; accentClass: string }
> = {
  article: {
    labelEn: 'Articles & Notes',
    labelFa: 'مطالب و مقالات',
    accentClass: 'text-cyan-700 dark:text-cyan-300',
  },
  news: {
    labelEn: 'News & Updates',
    labelFa: 'اخبار و رویدادها',
    accentClass: 'text-amber-700 dark:text-amber-300',
  },
  music: {
    labelEn: 'Music & Audio',
    labelFa: 'آهنگ و پادکست',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
  },
  interesting: {
    labelEn: 'Interesting Finds',
    labelFa: 'چیزهای جالب',
    accentClass: 'text-sky-700 dark:text-sky-300',
  },
  tutorial: {
    labelEn: 'Guides & Files',
    labelFa: 'آموزش و فایل',
    accentClass: 'text-indigo-700 dark:text-indigo-300',
  },
};

/**
 * Builds a deterministic nested discussion tree from a flat comment list.
 * Orphan replies (whose parent was deleted or not yet approved) promote cleanly
 * to top level so approved discussions never disappear.
 */
export function buildCommentTree(
  comments: ReadonlyArray<BlogComment>,
  maxDepth = 4
): BlogCommentNode[] {
  const sorted = [...comments].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );
  const byId = new Map<string, BlogCommentNode>();
  for (const c of sorted) {
    byId.set(c.id, { ...c, replies: [], depth: 0 });
  }

  const roots: BlogCommentNode[] = [];
  for (const node of byId.values()) {
    if (node.parentId && node.parentId !== node.id) {
      const parent = byId.get(node.parentId);
      if (parent) {
        parent.replies.push(node);
        continue;
      }
    }
    roots.push(node);
  }

  const assignDepth = (nodes: BlogCommentNode[], depth: number) => {
    for (const n of nodes) {
      n.depth = Math.min(depth, maxDepth);
      if (n.replies.length > 0) {
        assignDepth(n.replies, depth + 1);
      }
    }
  };
  assignDepth(roots, 0);

  return roots;
}
