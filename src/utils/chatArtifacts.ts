export type ChatArtifactType = 'html' | 'svg' | 'mermaid';

export interface ChatArtifact {
  id: string;
  type: ChatArtifactType;
  title: string;
  code: string;
  isComplete: boolean;
}

export type ChatMessageSegment =
  | { kind: 'markdown'; content: string }
  | { kind: 'artifact'; artifact: ChatArtifact };

const ARTIFACT_OPEN_TAG_RE = /<artifact\b([^>]*)>/gi;
const ARTIFACT_CLOSE_TAG = '</artifact>';

/**
 * Matches either:
 * 1) A fenced code block: ```(\w+)?\s*\n([\s\S]*?)```
 * 2) A raw SVG element: <svg\b[^>]*>[\s\S]*?<\/svg>
 * 3) A raw HTML document: <!DOCTYPE html>...</html> or <html>...</html>
 */
const HYBRID_MARKDOWN_CONTENT_RE =
  /(?:```([a-zA-Z0-9_-]+)?\s*\r?\n([\s\S]*?)```)|(<svg\b[^>]*>[\s\S]*?<\/svg>)|(?:<!DOCTYPE\s+html\b[^>]*>[\s\S]*?<\/html>|<html\b[^>]*>[\s\S]*?<\/html>)/gi;

function parseHtmlAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(attrText)) !== null) {
    const key = match[1].toLowerCase();
    const value = (match[2] ?? match[3] ?? match[4] ?? '').trim();
    if (value) {
      attrs[key] = value;
    }
  }
  return attrs;
}

export function normalizeArtifactType(rawType?: string, codeHint?: string): ChatArtifactType {
  const lower = (rawType || '').trim().toLowerCase();
  if (lower === 'mermaid' || lower === 'mmd' || lower === 'diagram') {
    if (codeHint && /^\s*<svg\b/i.test(codeHint)) return 'svg';
    return 'mermaid';
  }
  if (lower === 'svg') return 'svg';
  if (
    lower === 'html' ||
    lower === 'htm' ||
    lower === 'webview' ||
    lower === 'chart' ||
    lower === 'web' ||
    lower === 'app' ||
    lower === 'application/vnd.ant.html'
  ) {
    if (
      codeHint &&
      /^\s*<svg\b/i.test(codeHint) &&
      !/<script\b/i.test(codeHint) &&
      !/<!doctype\s+html/i.test(codeHint)
    ) {
      return 'svg';
    }
    return 'html';
  }
  if (codeHint) {
    const trimmed = codeHint.trim();
    if (/^<svg\b/i.test(trimmed) && trimmed.includes('</svg>') && !/<html\b/i.test(trimmed)) {
      return 'svg';
    }
    if (
      /^(?:graph|flowchart|sequenceDiagram|stateDiagram(?:-v2)?|classDiagram|erDiagram|gantt|pie|mindmap|timeline|gitGraph)\b/m.test(
        trimmed
      ) &&
      !/<[a-z]/i.test(trimmed)
    ) {
      return 'mermaid';
    }
  }
  return 'html';
}

export function unwrapArtifactCodeFence(rawCode: string): string {
  let code = (rawCode || '').replace(/^\r?\n/, '').replace(/\r?\n$/, '');
  const trimmed = code.trim();
  const fullFenceMatch =
    /^```(?:html|htm|svg|xml|mermaid|mmd|artifact-html|artifact-svg|artifact-mermaid)?\s*\r?\n([\s\S]*?)\r?\n?```$/i.exec(
      trimmed
    );
  if (fullFenceMatch) {
    code = fullFenceMatch[1];
  } else if (
    /^```(?:html|htm|svg|xml|mermaid|mmd)\s*\r?\n/i.test(trimmed) &&
    !trimmed.endsWith('```')
  ) {
    code = trimmed.replace(/^```(?:html|htm|svg|xml|mermaid|mmd)\s*\r?\n/i, '');
  }
  return code.trim();
}

export function extractTitleFromSvg(svgCode: string): string {
  const titleMatch = /<title\b[^>]*>([^<]+)<\/title>/i.exec(svgCode);
  if (titleMatch && titleMatch[1].trim()) {
    return titleMatch[1].trim().slice(0, 50);
  }
  const textMatches = Array.from(svgCode.matchAll(/<text\b[^>]*>([^<]+)<\/text>/gi))
    .map((m) => m[1].replace(/&amp;/g, '&').trim())
    .filter((t) => t.length >= 3 && !/^\d+$/.test(t) && !/^[0-9.]+[a-zA-Z%]?$/.test(t));
  if (textMatches.length >= 2) {
    return `${textMatches[0]} — ${textMatches[1]}`.slice(0, 50);
  }
  if (textMatches.length === 1) {
    return textMatches[0].slice(0, 50);
  }
  return 'Vector Schematic';
}

export function extractTitleFromHtml(htmlCode: string): string {
  const titleMatch = /<title\b[^>]*>([^<]+)<\/title>/i.exec(htmlCode);
  if (titleMatch && titleMatch[1].trim()) {
    return titleMatch[1].trim().slice(0, 50);
  }
  const h1Match = /<h1\b[^>]*>([^<]+)<\/h1>/i.exec(htmlCode);
  if (h1Match && h1Match[1].trim()) {
    return h1Match[1].trim().slice(0, 50);
  }
  return 'Interactive WebView';
}

function defaultTitleForType(type: ChatArtifactType, index: number): string {
  if (type === 'mermaid') return `Diagram ${index + 1}`;
  if (type === 'svg') return `Vector Diagram ${index + 1}`;
  return `Interactive WebView ${index + 1}`;
}

function makeArtifactSlug(rawId: string | undefined, messageId: string | undefined, index: number): string {
  const prefix = (messageId || 'msg').replace(/[^a-zA-Z0-9_-]/g, '-');
  const cleanId = (rawId || `artifact-${index + 1}`).replace(/[^a-zA-Z0-9_-]/g, '-');
  return `${prefix}__${index}__${cleanId}`;
}

function splitMarkdownSegmentByFencesAndRawMarkup(
  markdown: string,
  options: { isStreaming?: boolean; messageId?: string } | undefined,
  artifactCounter: { value: number },
  outSegments: ChatMessageSegment[],
  outArtifacts: ChatArtifact[]
): boolean {
  if (!markdown) return false;
  HYBRID_MARKDOWN_CONTENT_RE.lastIndex = 0;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let hasStreamingArtifact = false;

  while ((match = HYBRID_MARKDOWN_CONTENT_RE.exec(markdown)) !== null) {
    const before = markdown.slice(lastIdx, match.index);
    if (before.trim()) {
      outSegments.push({ kind: 'markdown', content: before });
    }

    const matchedStr = match[0];
    const isCodeFence = matchedStr.startsWith('```');

    if (isCodeFence) {
      const fenceLang = (match[1] || '').toLowerCase();
      const rawBody = match[2] ?? '';
      let promoted = false;
      let resolvedType: ChatArtifactType = 'html';
      let title = '';

      if (fenceLang === 'artifact-mermaid' || fenceLang === 'mermaid' || fenceLang === 'mmd') {
        promoted = true;
        resolvedType = 'mermaid';
        title = 'Flow & Architecture Diagram';
      } else if (fenceLang === 'artifact-svg' || fenceLang === 'svg') {
        promoted = true;
        resolvedType = 'svg';
        title = extractTitleFromSvg(rawBody);
      } else if (fenceLang === 'xml' && /<svg\b/i.test(rawBody) && /<\/svg>/i.test(rawBody)) {
        promoted = true;
        resolvedType = 'svg';
        title = extractTitleFromSvg(rawBody);
      } else if (
        fenceLang === 'artifact-html' ||
        fenceLang === 'html' ||
        fenceLang === 'htm'
      ) {
        if (/<svg\b/i.test(rawBody) && /<\/svg>/i.test(rawBody) && !/<canvas\b/i.test(rawBody)) {
          promoted = true;
          resolvedType = 'svg';
          title = extractTitleFromSvg(rawBody);
        } else if (
          /<!doctype\s+html|<html\b|<canvas\b|<script\b|<style\b/i.test(rawBody) ||
          fenceLang === 'artifact-html'
        ) {
          promoted = true;
          resolvedType = 'html';
          title = extractTitleFromHtml(rawBody);
        }
      }

      if (promoted) {
        const idx = artifactCounter.value++;
        const artifact: ChatArtifact = {
          id: makeArtifactSlug(undefined, options?.messageId, idx),
          type: resolvedType,
          title,
          code: rawBody.trim(),
          isComplete: true,
        };
        outArtifacts.push(artifact);
        outSegments.push({ kind: 'artifact', artifact });
      } else {
        outSegments.push({ kind: 'markdown', content: matchedStr });
      }
    } else if (/^<svg\b/i.test(matchedStr)) {
      // Raw top-level closed SVG element
      const idx = artifactCounter.value++;
      const artifact: ChatArtifact = {
        id: makeArtifactSlug(undefined, options?.messageId, idx),
        type: 'svg',
        title: extractTitleFromSvg(matchedStr),
        code: matchedStr.trim(),
        isComplete: true,
      };
      outArtifacts.push(artifact);
      outSegments.push({ kind: 'artifact', artifact });
    } else {
      // Raw top-level full HTML document
      const idx = artifactCounter.value++;
      const artifact: ChatArtifact = {
        id: makeArtifactSlug(undefined, options?.messageId, idx),
        type: 'html',
        title: extractTitleFromHtml(matchedStr),
        code: matchedStr.trim(),
        isComplete: true,
      };
      outArtifacts.push(artifact);
      outSegments.push({ kind: 'artifact', artifact });
    }

    lastIdx = match.index + matchedStr.length;
  }

  const tail = markdown.slice(lastIdx);

  // Check for unclosed streaming markup at the very tail of the message
  if (options?.isStreaming && tail) {
    const unclosedSvgMatch = /<svg\b[^>]*>(?:(?!<\/svg>)[\s\S])*$/i.exec(tail);
    if (unclosedSvgMatch) {
      const beforeUnclosed = tail.slice(0, unclosedSvgMatch.index);
      if (beforeUnclosed.trim()) {
        outSegments.push({ kind: 'markdown', content: beforeUnclosed });
      }
      const idx = artifactCounter.value++;
      const partialCode = unclosedSvgMatch[0].trim();
      const artifact: ChatArtifact = {
        id: makeArtifactSlug(undefined, options?.messageId, idx),
        type: 'svg',
        title: extractTitleFromSvg(partialCode) || 'Vector Schematic',
        code: partialCode,
        isComplete: false,
      };
      outArtifacts.push(artifact);
      outSegments.push({ kind: 'artifact', artifact });
      hasStreamingArtifact = true;
      return hasStreamingArtifact;
    }

    const unclosedHtmlMatch = /(?:<!DOCTYPE\s+html\b|<html\b)(?:(?!<\/html>)[\s\S])*$/i.exec(tail);
    if (unclosedHtmlMatch) {
      const beforeUnclosed = tail.slice(0, unclosedHtmlMatch.index);
      if (beforeUnclosed.trim()) {
        outSegments.push({ kind: 'markdown', content: beforeUnclosed });
      }
      const idx = artifactCounter.value++;
      const partialCode = unclosedHtmlMatch[0].trim();
      const artifact: ChatArtifact = {
        id: makeArtifactSlug(undefined, options?.messageId, idx),
        type: 'html',
        title: extractTitleFromHtml(partialCode) || 'Interactive WebView',
        code: partialCode,
        isComplete: false,
      };
      outArtifacts.push(artifact);
      outSegments.push({ kind: 'artifact', artifact });
      hasStreamingArtifact = true;
      return hasStreamingArtifact;
    }
  }

  if (tail.trim()) {
    outSegments.push({ kind: 'markdown', content: tail });
  }

  return hasStreamingArtifact;
}

export function parseArtifactsFromMarkdown(
  rawText: string,
  options?: { isStreaming?: boolean; messageId?: string }
): {
  segments: ChatMessageSegment[];
  artifacts: ChatArtifact[];
  hasStreamingArtifact: boolean;
} {
  const text = typeof rawText === 'string' ? rawText : '';
  if (!text) {
    return { segments: [], artifacts: [], hasStreamingArtifact: false };
  }

  const segments: ChatMessageSegment[] = [];
  const artifacts: ChatArtifact[] = [];
  const counter = { value: 0 };
  let hasStreamingArtifact = false;

  let cursor = 0;
  ARTIFACT_OPEN_TAG_RE.lastIndex = 0;

  while (cursor < text.length) {
    ARTIFACT_OPEN_TAG_RE.lastIndex = cursor;
    const openMatch = ARTIFACT_OPEN_TAG_RE.exec(text);
    if (!openMatch) {
      const remaining = text.slice(cursor);
      const streamFlag = splitMarkdownSegmentByFencesAndRawMarkup(
        remaining,
        options,
        counter,
        segments,
        artifacts
      );
      if (streamFlag) {
        hasStreamingArtifact = true;
      }
      break;
    }

    const beforeOpen = text.slice(cursor, openMatch.index);
    if (beforeOpen.trim()) {
      const streamFlag = splitMarkdownSegmentByFencesAndRawMarkup(
        beforeOpen,
        options,
        counter,
        segments,
        artifacts
      );
      if (streamFlag) {
        hasStreamingArtifact = true;
      }
    }

    const openTagEnd = openMatch.index + openMatch[0].length;
    const closeIdx = text.toLowerCase().indexOf(ARTIFACT_CLOSE_TAG, openTagEnd);
    const attrs = parseHtmlAttributes(openMatch[1] || '');
    const idx = counter.value++;

    if (closeIdx === -1) {
      // Unclosed <artifact> tag
      const partialCode = unwrapArtifactCodeFence(text.slice(openTagEnd));
      const resolvedType = normalizeArtifactType(attrs.type, partialCode);
      const artifact: ChatArtifact = {
        id: makeArtifactSlug(attrs.id, options?.messageId, idx),
        type: resolvedType,
        title: attrs.title || defaultTitleForType(resolvedType, idx),
        code: partialCode,
        isComplete: !options?.isStreaming && partialCode.length > 0,
      };
      if (!artifact.isComplete) {
        hasStreamingArtifact = true;
      }
      artifacts.push(artifact);
      segments.push({ kind: 'artifact', artifact });
      break;
    }

    const rawBody = text.slice(openTagEnd, closeIdx);
    const cleanCode = unwrapArtifactCodeFence(rawBody);
    const resolvedType = normalizeArtifactType(attrs.type, cleanCode);
    const artifact: ChatArtifact = {
      id: makeArtifactSlug(attrs.id, options?.messageId, idx),
      type: resolvedType,
      title: attrs.title || defaultTitleForType(resolvedType, idx),
      code: cleanCode,
      isComplete: true,
    };
    artifacts.push(artifact);
    segments.push({ kind: 'artifact', artifact });
    cursor = closeIdx + ARTIFACT_CLOSE_TAG.length;
  }

  return { segments, artifacts, hasStreamingArtifact };
}

export function sanitizeSvgCode(rawSvg: string): string {
  const unwrapped = unwrapArtifactCodeFence(rawSvg);
  const start = unwrapped.search(/<svg\b/i);
  if (start === -1) return '';
  const end = unwrapped.toLowerCase().lastIndexOf('</svg>');
  let svg = end !== -1 && end > start ? unwrapped.slice(start, end + 6) : unwrapped.slice(start);

  // Remove dangerous elements (`<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`)
  svg = svg
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '');

  // Strip inline event handlers (`onload=...`, `onclick=...`) and dangerous URI schemes
  svg = svg
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /\s(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^']*')/gi,
      ''
    );

  // Ensure XML namespace and responsive scaling attributes on root <svg>
  svg = svg.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    let nextAttrs = attrs || '';
    if (!/\bxmlns\s*=/i.test(nextAttrs)) {
      nextAttrs += ' xmlns="http://www.w3.org/2000/svg"';
    }
    if (!/\bviewBox\s*=/i.test(nextAttrs)) {
      const wMatch = /\bwidth\s*=\s*["']?(\d+(?:\.\d+)?)(?:px)?["']?/i.exec(nextAttrs);
      const hMatch = /\bheight\s*=\s*["']?(\d+(?:\.\d+)?)(?:px)?["']?/i.exec(nextAttrs);
      if (wMatch && hMatch) {
        nextAttrs += ` viewBox="0 0 ${wMatch[1]} ${hMatch[1]}"`;
      }
    }
    return `<svg${nextAttrs}>`;
  });

  return svg.trim();
}

const BASE_SANDBOX_CSS = `<style id="ai-artifact-base-css">
:where(html){color-scheme:dark;}
:where(*,*::before,*::after){box-sizing:border-box;}
:where(html,body){margin:0;padding:0;min-height:100%;background:#0d1117;color:#e6edf3;font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Vazirmatn',sans-serif;line-height:1.5;}
:where(canvas,svg,img){max-width:100%;}
</style>`;

export function prepareSandboxedHtmlDoc(
  rawHtml: string,
  options?: { isRtl?: boolean }
): string {
  let html = unwrapArtifactCodeFence(rawHtml);

  // Remove external <script src="..."> tags (blocked by strict parent CSP) and <base> / meta-refresh tags.
  // Keep inline <script> blocks intact so interactive Canvas/SVG charts, waveforms, and sliders run cleanly.
  html = html
    .replace(/<script\b[^>]*\bsrc\s*=[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\bsrc\s*=[^>]*\/?>/gi, '')
    .replace(/<base\b[^>]*>/gi, '')
    .replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '');

  const hasHtmlRoot = /<html\b/i.test(html);
  const hasHead = /<head\b/i.test(html);

  if (!hasHtmlRoot) {
    const dirAttr = options?.isRtl ? ' dir="auto"' : '';
    return `<!DOCTYPE html>
<html lang="${options?.isRtl ? 'fa' : 'en'}"${dirAttr}>
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${BASE_SANDBOX_CSS}
</head>
<body>
${html}
</body>
</html>`;
  }

  if (hasHead) {
    return html.replace(/<head\b([^>]*)>/i, `<head$1>\n${BASE_SANDBOX_CSS}`);
  }

  return html.replace(
    /<html\b([^>]*)>/i,
    `<html$1>\n<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />\n${BASE_SANDBOX_CSS}</head>`
  );
}

export function getArtifactDownloadSpec(artifact: ChatArtifact): {
  filename: string;
  mimeType: string;
  content: string;
} {
  const safeBase =
    (artifact.title || 'artifact')
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'artifact';

  if (artifact.type === 'svg') {
    return {
      filename: `${safeBase}.svg`,
      mimeType: 'image/svg+xml;charset=utf-8',
      content: sanitizeSvgCode(artifact.code) || artifact.code,
    };
  }
  if (artifact.type === 'mermaid') {
    return {
      filename: `${safeBase}.mmd`,
      mimeType: 'text/plain;charset=utf-8',
      content: artifact.code,
    };
  }
  return {
    filename: `${safeBase}.html`,
    mimeType: 'text/html;charset=utf-8',
    content: prepareSandboxedHtmlDoc(artifact.code),
  };
}

export function summarizeChatMessageForHistory(rawText: string, maxLen = 900): string {
  if (!rawText) return '';
  let compact = rawText;

  if (compact.includes('<artifact')) {
    compact = compact.replace(
      /<artifact\b([^>]*)>([\s\S]*?)(?:<\/artifact>|$)/gi,
      (_full, attrsText: string, body: string) => {
        const attrs = parseHtmlAttributes(attrsText || '');
        const title = attrs.title || 'Artifact';
        const type = attrs.type || 'html';
        const snippet = body.replace(/\s+/g, ' ').trim().slice(0, 160);
        return `\n[Generated Artifact: title="${title}" type="${type}" preview="${snippet}"]\n`;
      }
    );
  }

  if (/<svg\b/i.test(compact)) {
    compact = compact.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, (svgCode: string) => {
      const title = extractTitleFromSvg(svgCode);
      return `\n[Generated Vector Diagram: "${title}"]\n`;
    });
  }

  if (/(?:<!DOCTYPE\s+html|<html\b)/i.test(compact)) {
    compact = compact.replace(
      /(?:<!DOCTYPE\s+html\b[^>]*>[\s\S]*?<\/html>|<html\b[^>]*>[\s\S]*?<\/html>)/gi,
      (htmlCode: string) => {
        const title = extractTitleFromHtml(htmlCode);
        return `\n[Generated HTML WebView: "${title}"]\n`;
      }
    );
  }

  return compact.trim().slice(0, maxLen);
}
