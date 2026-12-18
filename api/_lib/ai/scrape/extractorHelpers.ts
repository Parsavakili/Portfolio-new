/**
 * Low-level HTML decoding, URL resolution, metadata, JSON-LD, and table helpers
 * extracted from extractor.ts so each scrape module stays small and focused.
 */

export function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const code = parseInt(h, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : '';
    });
}

export function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function resolveAbsoluteUrl(href: string, baseUrl: string): string | null {
  const clean = decodeEntities(href).trim();
  if (!clean || /^(?:javascript|mailto|tel|data|blob):/i.test(clean)) return null;
  try {
    const resolved = new URL(clean, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    resolved.hash = '';
    return resolved.toString();
  } catch {
    return null;
  }
}

export function extractHtmlMeta(html: string): {
  title: string;
  description: string;
  ogMetadata: Record<string, string>;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 200) : '';
  let description = '';
  const ogMetadata: Record<string, string> = {};

  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const nameMatch = tag.match(/\b(?:name|property)\s*=\s*["']([^"']+)["']/i);
    const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
    if (!nameMatch || !contentMatch) continue;
    const key = nameMatch[1].toLowerCase().trim();
    const val = decodeEntities(contentMatch[1]).replace(/\s+/g, ' ').trim().slice(0, 320);
    if (!val) continue;
    if (key === 'description' && !description) description = val;
    if (key.startsWith('og:')) ogMetadata[key] = val;
  }

  return {
    title: title || ogMetadata['og:title'] || '',
    description: description || ogMetadata['og:description'] || '',
    ogMetadata,
  };
}

function summarizeJsonLdNode(node: unknown): string | null {
  if (!node || typeof node !== 'object') return null;
  const rec = node as Record<string, unknown>;
  const type = Array.isArray(rec['@type'])
    ? rec['@type'].join('/')
    : String(rec['@type'] ?? 'Item');
  const fields: string[] = [`type=${type}`];
  for (const k of [
    'name',
    'headline',
    'sku',
    'brand',
    'datePublished',
    'price',
    'priceCurrency',
    'availability',
  ]) {
    const v = rec[k];
    if (typeof v === 'string' || typeof v === 'number') {
      fields.push(`${k}=${String(v).slice(0, 100)}`);
    } else if (v && typeof v === 'object' && 'name' in (v as Record<string, unknown>)) {
      fields.push(`${k}=${String((v as Record<string, unknown>).name).slice(0, 80)}`);
    }
  }
  const offers = rec.offers as
    | Record<string, unknown>
    | Array<Record<string, unknown>>
    | undefined;
  const firstOffer = Array.isArray(offers) ? offers[0] : offers;
  if (firstOffer && typeof firstOffer === 'object') {
    if (firstOffer.price !== undefined) fields.push(`offer.price=${String(firstOffer.price)}`);
    if (firstOffer.priceCurrency) {
      fields.push(`offer.currency=${String(firstOffer.priceCurrency)}`);
    }
    if (firstOffer.availability) {
      fields.push(`offer.availability=${String(firstOffer.availability).split('/').pop()}`);
    }
  }
  return fields.length > 1 ? fields.join(', ') : null;
}

export function extractJsonLdSummaries(html: string): string[] {
  const summaries: string[] = [];
  const matches = html.matchAll(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const m of matches) {
    if (summaries.length >= 6) break;
    try {
      const parsed = JSON.parse(m[1].trim()) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === 'object' &&
            Array.isArray((parsed as { '@graph'?: unknown[] })['@graph'])
          ? (parsed as { '@graph': unknown[] })['@graph']
          : [parsed];
      for (const item of items) {
        const s = summarizeJsonLdNode(item);
        if (s) summaries.push(s.slice(0, 360));
        if (summaries.length >= 6) break;
      }
    } catch {
      // ignore malformed JSON-LD blocks
    }
  }
  return summaries;
}

export function convertTableToMarkdown(tableHtml: string): string {
  const rows: string[][] = [];
  for (const rm of tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells: string[] = [];
    for (const cm of rm[1].matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)) {
      cells.push(stripTags(cm[1]).replace(/\|/g, '\\|').slice(0, 120));
    }
    if (cells.length > 0 && cells.some(Boolean)) rows.push(cells);
    if (rows.length >= 40) break;
  }
  if (rows.length === 0) return '';
  const cols = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: cols }, (_, i) => r[i] ?? '');
  const header = `| ${pad(rows[0]).join(' | ')} |`;
  const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
  const body = rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`);
  return [header, sep, ...body].join('\n');
}
