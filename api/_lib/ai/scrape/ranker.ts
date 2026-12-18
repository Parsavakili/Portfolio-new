/**
 * Ranks and selects the most relevant page sections for the user's request
 * instead of blindly slicing from character 0, while preserving document order.
 */

import type { ExtractedPage, PageSection, RankedPageContent, ScrapeIntent } from './types';

function scoreSection(section: PageSection, intent: ScrapeIntent): number {
  let score = 0;
  const hay = `${section.heading}\n${section.content}`.toLowerCase();

  if (section.kind === 'jsonld') score += 12;
  if (section.kind === 'intro') score += 8;
  if (section.kind === 'table') score += intent.requestedFormat === 'table' || intent.requestedFormat === 'csv' || intent.requestedFormat === 'json' ? 14 : 7;
  if (section.hasNumbersOrPrices) score += 4;
  if (intent.requestedFormat === 'links' && /\]\(https?:\/\//.test(section.content)) {
    score += 12;
  }

  for (const entity of intent.targetEntities) {
    const e = entity.toLowerCase();
    if (e && hay.includes(e)) score += 10;
  }

  for (const kw of intent.keywords) {
    if (!kw) continue;
    const hLower = section.heading.toLowerCase();
    if (hLower.includes(kw)) score += 6;
    if (hay.includes(kw)) score += 3;
  }

  // Slight boost for concise high-density sections over huge boilerplate blobs.
  if (section.content.length > 0 && section.content.length <= 2500) score += 1;
  return score;
}

function buildMetaHeader(page: ExtractedPage): string {
  const lines: string[] = [];
  if (page.title) lines.push(`Title: ${page.title}`);
  if (page.description) lines.push(`Description: ${page.description}`);
  const ogEntries = Object.entries(page.ogMetadata).slice(0, 4);
  for (const [k, v] of ogEntries) {
    if (k === 'og:title' && v === page.title) continue;
    if (k === 'og:description' && v === page.description) continue;
    lines.push(`${k}: ${v}`);
  }
  return lines.join('\n');
}

export function selectRelevantSections(
  page: ExtractedPage,
  intent: ScrapeIntent,
  maxChars = 15_000,
): RankedPageContent {
  const budget = Math.max(400, maxChars);
  const metaHeader = buildMetaHeader(page);
  const pinned: PageSection[] = [];
  const candidates: Array<{ section: PageSection; score: number }> = [];

  for (const section of page.sections) {
    if (section.kind === 'jsonld') {
      pinned.push(section);
    } else {
      candidates.push({ section, score: scoreSection(section, intent) });
    }
  }

  // If verbatim mode is requested, preserve document order directly from start up to budget.
  const orderedChosen: PageSection[] = [];
  let usedChars = metaHeader ? metaHeader.length + 2 : 0;
  const chosenIds = new Set<number>();

  const tryAdd = (sec: PageSection): boolean => {
    const cost = sec.content.length + 2;
    if (usedChars + cost <= budget) {
      orderedChosen.push(sec);
      chosenIds.add(sec.id);
      usedChars += cost;
      return true;
    }
    return false;
  };

  for (const sec of pinned) {
    tryAdd(sec);
  }

  if (intent.requestedFormat === 'verbatim') {
    for (const c of candidates) {
      if (!tryAdd(c.section)) {
        const remaining = budget - usedChars;
        if (remaining > 180) {
          orderedChosen.push({
            ...c.section,
            content: c.section.content.slice(0, remaining - 3).trim() + '…',
          });
          chosenIds.add(c.section.id);
          usedChars = budget;
        }
        break;
      }
    }
  } else {
    // Pin intro section when available, then greedily pick highest-scoring sections.
    const intro = candidates.find((c) => c.section.kind === 'intro');
    if (intro && !chosenIds.has(intro.section.id)) {
      tryAdd(intro.section);
    }

    const sortedByScore = candidates
      .filter((c) => !chosenIds.has(c.section.id))
      .sort((a, b) => b.score - a.score || a.section.order - b.section.order);

    for (const c of sortedByScore) {
      if (tryAdd(c.section)) continue;
      // If a single matching section is slightly larger than remaining budget, clip it cleanly.
      const remaining = budget - usedChars;
      if (remaining > 300 && c.score > 0) {
        orderedChosen.push({
          ...c.section,
          content: c.section.content.slice(0, remaining - 3).trim() + '…',
        });
        chosenIds.add(c.section.id);
        usedChars = budget;
        break;
      }
    }
  }

  // Re-order selected sections in original document order for coherent reading.
  orderedChosen.sort((a, b) => a.order - b.order);

  const blocks: string[] = [];
  if (metaHeader) blocks.push(metaHeader);
  for (const sec of orderedChosen) {
    blocks.push(sec.content);
  }
  const selectedMarkdown = blocks.join('\n\n').slice(0, budget);
  const originalChars = page.diagnostics.originalChars || page.markdown.length;
  const truncated =
    selectedMarkdown.length < originalChars ||
    orderedChosen.length < page.sections.length;

  return {
    page,
    selectedMarkdown,
    selectedSectionCount: orderedChosen.length,
    totalSectionCount: page.sections.length,
    diagnostics: {
      ...page.diagnostics,
      originalChars,
      includedChars: selectedMarkdown.length,
      truncated,
    },
  };
}
