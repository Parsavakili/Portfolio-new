/**
 * Pure, dependency-free SVG allowlist sanitizer safe in both browser and Node.js runtimes.
 * Uses a state-machine tag/attribute parser (no fragile regex attribute stripping) so
 * slash-separated event handlers, entity-encoded URIs, and SMIL injection tags are neutralized.
 */

const ALLOWED_SVG_TAGS = new Set<string>([
  'svg', 'g', 'defs', 'symbol', 'use', 'title', 'desc', 'switch', 'view',
  'circle', 'ellipse', 'line', 'path', 'polygon', 'polyline', 'rect',
  'text', 'tspan', 'textPath',
  'linearGradient', 'radialGradient', 'stop', 'pattern', 'clipPath', 'mask', 'marker',
  'filter', 'feBlend', 'feColorMatrix', 'feComponentTransfer', 'feComposite',
  'feConvolveMatrix', 'feDiffuseLighting', 'feDisplacementMap', 'feDistantLight',
  'feDropShadow', 'feFlood', 'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR',
  'feGaussianBlur', 'feImage', 'feMerge', 'feMergeNode', 'feMorphology',
  'feOffset', 'fePointLight', 'feSpecularLighting', 'feSpotLight', 'feTile', 'feTurbulence',
  'a', 'image',
]);

/** Elements whose entire subtree must be dropped (including nested text/children). */
const DROP_SUBTREE_TAGS = new Set<string>([
  'script', 'foreignobject', 'iframe', 'object', 'embed', 'style',
  'audio', 'video', 'canvas', 'form', 'input', 'button', 'textarea', 'select',
  'link', 'meta', 'base', 'metadata',
  'animate', 'animatecolor', 'animatemotion', 'animatetransform',
  'set', 'handler', 'listener', 'discard', 'mpath',
]);

const FORBIDDEN_ATTR_NAMES = new Set<string>([
  'attributename', 'attributetype', 'formaction', 'action', 'srcdoc',
  'data', 'codebase', 'background', 'dynsrc', 'lowsrc', 'ping',
  'xlink:actuate', 'xlink:arcrole', 'xlink:role', 'xlink:show', 'xlink:title',
]);

const FRAGMENT_ONLY_HREF_TAGS = new Set<string>([
  'use', 'textpath', 'pattern', 'lineargradient', 'radialgradient', 'feimage', 'filter', 'clippath', 'mask', 'marker',
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  colon: ':',
  tab: '\t',
  newline: '\n',
  nbsp: ' ',
};

const ALLOWED_TAG_BY_LOWER = new Map<string, string>(
  Array.from(ALLOWED_SVG_TAGS, (tag) => [tag.toLowerCase(), tag])
);

function decodeHtmlEntities(input: string): string {
  let prev = input;
  for (let pass = 0; pass < 3; pass++) {
    const next = prev
      .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
      })
      .replace(/&#([0-9]+);?/g, (_m, dec: string) => {
        const code = Number.parseInt(dec, 10);
        return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
      })
      .replace(/&([a-z]+);/gi, (full, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? full);
    if (next === prev) break;
    prev = next;
  }
  return prev;
}

function escapeXmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function normalizeForSchemeCheck(raw: string): string {
  const decoded = decodeHtmlEntities(raw);
  // Strip ASCII whitespace and control chars used to obfuscate schemes like "java\tscript:"
  let compact = '';
  for (let i = 0; i < decoded.length; i++) {
    const code = decoded.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) continue;
    compact += decoded[i];
  }
  return compact.toLowerCase();
}

function isSafeSvgHref(tagLower: string, rawValue: string): boolean {
  const normalized = normalizeForSchemeCheck(rawValue);
  if (!normalized) return false;
  if (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('blob:') ||
    normalized.startsWith('file:') ||
    normalized.startsWith('data:text/') ||
    normalized.startsWith('data:image/svg')
  ) {
    return false;
  }
  if (normalized.startsWith('#')) return true;
  if (FRAGMENT_ONLY_HREF_TAGS.has(tagLower)) return false;
  if (tagLower === 'image') {
    return /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=]+$/i.test(normalized);
  }
  if (tagLower === 'a') {
    return normalized.startsWith('https://') || normalized.startsWith('http://');
  }
  return false;
}

function sanitizeInlineStyle(rawValue: string): string | null {
  const normalized = normalizeForSchemeCheck(rawValue);
  if (
    normalized.includes('javascript:') ||
    normalized.includes('vbscript:') ||
    normalized.includes('expression(') ||
    normalized.includes('@import') ||
    normalized.includes('behavior:') ||
    normalized.includes('-moz-binding') ||
    normalized.includes('url(')
  ) {
    return null;
  }
  return decodeHtmlEntities(rawValue);
}

interface ParsedAttr {
  name: string;
  value: string;
}

function parseTagAttributes(raw: string): { attrs: ParsedAttr[]; selfClosing: boolean } {
  const attrs: ParsedAttr[] = [];
  let i = 0;
  let selfClosing = false;
  const len = raw.length;

  while (i < len) {
    // Skip whitespace and stray `/` separators (e.g. `<svg/onload=alert(1)>`)
    while (i < len && (raw.charCodeAt(i) <= 0x20 || raw[i] === '/')) {
      if (raw[i] === '/' && i === len - 1) {
        selfClosing = true;
      }
      i++;
    }
    if (i >= len) break;

    const nameStart = i;
    while (i < len && raw.charCodeAt(i) > 0x20 && raw[i] !== '=' && raw[i] !== '/' && raw[i] !== '>') {
      i++;
    }
    const name = raw.slice(nameStart, i).trim();
    if (!name) {
      i++;
      continue;
    }

    while (i < len && raw.charCodeAt(i) <= 0x20) i++;

    let value = '';
    if (i < len && raw[i] === '=') {
      i++;
      while (i < len && raw.charCodeAt(i) <= 0x20) i++;
      if (i < len && (raw[i] === '"' || raw[i] === "'")) {
        const quote = raw[i];
        i++;
        const valStart = i;
        while (i < len && raw[i] !== quote) i++;
        value = raw.slice(valStart, i);
        if (i < len) i++;
      } else {
        const valStart = i;
        while (i < len && raw.charCodeAt(i) > 0x20 && raw[i] !== '>') i++;
        value = raw.slice(valStart, i);
      }
    }
    attrs.push({ name, value });
  }

  return { attrs, selfClosing };
}

function findTagEnd(src: string, start: number): number {
  let quote: string | null = null;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

export function sanitizeSvgMarkup(rawSvg: string): string {
  const start = rawSvg.search(/<svg(?:\s|\/|>)/i);
  if (start === -1) return '';
  const end = rawSvg.toLowerCase().lastIndexOf('</svg>');
  const slice = end !== -1 && end > start ? rawSvg.slice(start, end + 6) : rawSvg.slice(start);

  const out: string[] = [];
  const skipStack: string[] = [];
  let cursor = 0;
  let rootSvgSeen = false;

  while (cursor < slice.length) {
    const lt = slice.indexOf('<', cursor);
    if (lt === -1) {
      if (skipStack.length === 0) out.push(escapeXmlText(slice.slice(cursor)));
      break;
    }
    if (lt > cursor && skipStack.length === 0) {
      out.push(escapeXmlText(slice.slice(cursor, lt)));
    }

    // Strip comments, CDATA, processing instructions, doctypes
    if (slice.startsWith('<!--', lt)) {
      const cEnd = slice.indexOf('-->', lt + 4);
      cursor = cEnd === -1 ? slice.length : cEnd + 3;
      continue;
    }
    if (slice.startsWith('<![CDATA[', lt)) {
      const cEnd = slice.indexOf(']]>', lt + 9);
      cursor = cEnd === -1 ? slice.length : cEnd + 3;
      continue;
    }
    if (slice.startsWith('<?', lt) || slice.startsWith('<!', lt)) {
      const pEnd = slice.indexOf('>', lt + 2);
      cursor = pEnd === -1 ? slice.length : pEnd + 1;
      continue;
    }

    const gt = findTagEnd(slice, lt + 1);
    if (gt === -1) break;
    const rawInside = slice.slice(lt + 1, gt);
    cursor = gt + 1;

    const trimmed = rawInside.trim();
    if (!trimmed) continue;

    if (trimmed[0] === '/') {
      const closeName = trimmed.slice(1).trim().toLowerCase().split(/[\s/]+/)[0] || '';
      if (skipStack.length > 0) {
        const idx = skipStack.lastIndexOf(closeName);
        if (idx !== -1) skipStack.length = idx;
        continue;
      }
      const canonical = ALLOWED_TAG_BY_LOWER.get(closeName);
      if (canonical) out.push(`</${canonical}>`);
      continue;
    }

    const nameMatch = /^([A-Za-z][A-Za-z0-9:_-]*)([\s\S]*)$/.exec(trimmed);
    if (!nameMatch) continue;
    const tagLower = nameMatch[1].toLowerCase();
    const rest = nameMatch[2] || '';
    const { attrs, selfClosing } = parseTagAttributes(rest);

    if (DROP_SUBTREE_TAGS.has(tagLower)) {
      if (!selfClosing) skipStack.push(tagLower);
      continue;
    }
    if (skipStack.length > 0) continue;

    const canonicalTag = ALLOWED_TAG_BY_LOWER.get(tagLower);
    if (!canonicalTag) continue;

    const safeAttrs: string[] = [];
    let hasXmlns = false;
    let hasViewBox = false;
    let widthVal: string | null = null;
    let heightVal: string | null = null;

    for (const { name, value } of attrs) {
      const attrLower = name.toLowerCase();
      if (!/^[a-z][a-z0-9:_-]*$/i.test(name)) continue;
      if (attrLower.startsWith('on')) continue;
      if (FORBIDDEN_ATTR_NAMES.has(attrLower)) continue;

      if (attrLower === 'href' || attrLower === 'xlink:href' || attrLower === 'src') {
        if (!isSafeSvgHref(tagLower, value)) continue;
        safeAttrs.push(`${name}="${escapeXmlAttr(decodeHtmlEntities(value))}"`);
        continue;
      }
      if (attrLower === 'style') {
        const cleanStyle = sanitizeInlineStyle(value);
        if (cleanStyle === null) continue;
        safeAttrs.push(`style="${escapeXmlAttr(cleanStyle)}"`);
        continue;
      }
      const decodedVal = decodeHtmlEntities(value);
      if (attrLower === 'xmlns') hasXmlns = true;
      if (attrLower === 'viewbox') hasViewBox = true;
      if (attrLower === 'width') widthVal = decodedVal;
      if (attrLower === 'height') heightVal = decodedVal;
      safeAttrs.push(`${name}="${escapeXmlAttr(decodedVal)}"`);
    }

    if (!rootSvgSeen && tagLower === 'svg') {
      rootSvgSeen = true;
      if (!hasXmlns) safeAttrs.push('xmlns="http://www.w3.org/2000/svg"');
      if (!hasViewBox && widthVal && heightVal) {
        const w = /^(\d+(?:\.\d+)?)(?:px)?$/i.exec(widthVal.trim());
        const h = /^(\d+(?:\.\d+)?)(?:px)?$/i.exec(heightVal.trim());
        if (w && h) safeAttrs.push(`viewBox="0 0 ${w[1]} ${h[1]}"`);
      }
    }

    const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
    out.push(selfClosing ? `<${canonicalTag}${attrStr}/>` : `<${canonicalTag}${attrStr}>`);
  }

  return out.join('').trim();
}
