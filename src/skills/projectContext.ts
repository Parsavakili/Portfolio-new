/**
 * Project Context Engine (Glossary & Architectural Decision Records)
 *
 * Deterministic local storage and prompt injection layer for:
 *   - Project Glossary (canonical technical terms, acronyms, domain vocabulary)
 *   - Architectural Decision Records (ADRs: status, context, decision, consequences)
 *
 * Supports one-click "Accept & Save" proposals emitted by `/grill-with-docs`
 * and strictly zero-token deterministic serialization for Layer 3 prompt injection.
 */

export interface GlossaryEntry {
  id: string;
  term: string;
  definition: string;
  category?: string;
  createdAt: number;
  updatedAt: number;
}

export type AdrStatus = 'proposed' | 'accepted' | 'rejected' | 'superseded';

export interface AdrEntry {
  id: string;
  title: string;
  status: AdrStatus;
  context: string;
  decision: string;
  consequences: string;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectContext {
  sessionId: string;
  enabled: boolean;
  glossary: GlossaryEntry[];
  adrs: AdrEntry[];
  updatedAt: number;
}

export interface ProjectContextStorageAdapter {
  get(sessionId: string): ProjectContext | null;
  save(context: ProjectContext): void;
  clear(sessionId: string): void;
}

const STORAGE_PREFIX = 'parsa_project_context_v1:';

export class LocalStorageProjectContextAdapter implements ProjectContextStorageAdapter {
  private getStorage(): Storage | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    return null;
  }

  get(sessionId: string): ProjectContext | null {
    const storage = this.getStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(`${STORAGE_PREFIX}${sessionId}`);
      if (!raw) return null;
      return JSON.parse(raw) as ProjectContext;
    } catch {
      return null;
    }
  }

  save(context: ProjectContext): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(
        `${STORAGE_PREFIX}${context.sessionId}`,
        JSON.stringify(context)
      );
    } catch {
      // Ignore quota errors
    }
  }

  clear(sessionId: string): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.removeItem(`${STORAGE_PREFIX}${sessionId}`);
    } catch {
      // Ignore
    }
  }
}

export class MemoryProjectContextAdapter implements ProjectContextStorageAdapter {
  private readonly store = new Map<string, ProjectContext>();

  get(sessionId: string): ProjectContext | null {
    const item = this.store.get(sessionId);
    return item ? JSON.parse(JSON.stringify(item)) : null;
  }

  save(context: ProjectContext): void {
    this.store.set(context.sessionId, JSON.parse(JSON.stringify(context)));
  }

  clear(sessionId: string): void {
    this.store.delete(sessionId);
  }
}

export class ProjectContextStore {
  private adapter: ProjectContextStorageAdapter;

  constructor(adapter?: ProjectContextStorageAdapter) {
    this.adapter =
      adapter ??
      (typeof window !== 'undefined' && window.localStorage
        ? new LocalStorageProjectContextAdapter()
        : new MemoryProjectContextAdapter());
  }

  setAdapter(adapter: ProjectContextStorageAdapter): void {
    this.adapter = adapter;
  }

  getContext(sessionId: string): ProjectContext {
    const existing = this.adapter.get(sessionId);
    if (existing) return existing;
    const initial: ProjectContext = {
      sessionId,
      enabled: true,
      glossary: [],
      adrs: [],
      updatedAt: Date.now(),
    };
    this.adapter.save(initial);
    return initial;
  }

  saveContext(context: ProjectContext): void {
    this.adapter.save({
      ...context,
      updatedAt: Date.now(),
    });
  }

  toggleEnabled(sessionId: string, enabled?: boolean): boolean {
    const ctx = this.getContext(sessionId);
    const next = enabled !== undefined ? enabled : !ctx.enabled;
    ctx.enabled = next;
    this.saveContext(ctx);
    return next;
  }

  addGlossaryEntry(
    sessionId: string,
    entry: Omit<GlossaryEntry, 'id' | 'createdAt' | 'updatedAt'>
  ): GlossaryEntry {
    const ctx = this.getContext(sessionId);
    const now = Date.now();
    const newEntry: GlossaryEntry = {
      id: `gl_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      term: entry.term.trim(),
      definition: entry.definition.trim(),
      category: entry.category?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    // Replace duplicate term if exists, or append
    const idx = ctx.glossary.findIndex(
      (g) => g.term.toLowerCase() === newEntry.term.toLowerCase()
    );
    if (idx >= 0) {
      ctx.glossary[idx] = newEntry;
    } else {
      ctx.glossary.push(newEntry);
    }
    this.saveContext(ctx);
    return newEntry;
  }

  removeGlossaryEntry(sessionId: string, id: string): boolean {
    const ctx = this.getContext(sessionId);
    const initialLen = ctx.glossary.length;
    ctx.glossary = ctx.glossary.filter((g) => g.id !== id);
    if (ctx.glossary.length !== initialLen) {
      this.saveContext(ctx);
      return true;
    }
    return false;
  }

  addAdrEntry(
    sessionId: string,
    entry: Omit<AdrEntry, 'id' | 'createdAt' | 'updatedAt'>
  ): AdrEntry {
    const ctx = this.getContext(sessionId);
    const now = Date.now();
    const newAdr: AdrEntry = {
      id: `adr_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: entry.title.trim(),
      status: entry.status || 'accepted',
      context: entry.context.trim(),
      decision: entry.decision.trim(),
      consequences: entry.consequences.trim(),
      createdAt: now,
      updatedAt: now,
    };
    ctx.adrs.push(newAdr);
    this.saveContext(ctx);
    return newAdr;
  }

  updateAdrStatus(sessionId: string, id: string, status: AdrStatus): boolean {
    const ctx = this.getContext(sessionId);
    const target = ctx.adrs.find((a) => a.id === id);
    if (target) {
      target.status = status;
      target.updatedAt = Date.now();
      this.saveContext(ctx);
      return true;
    }
    return false;
  }

  removeAdrEntry(sessionId: string, id: string): boolean {
    const ctx = this.getContext(sessionId);
    const initialLen = ctx.adrs.length;
    ctx.adrs = ctx.adrs.filter((a) => a.id !== id);
    if (ctx.adrs.length !== initialLen) {
      this.saveContext(ctx);
      return true;
    }
    return false;
  }

  clearContext(sessionId: string): void {
    this.adapter.clear(sessionId);
  }
}

export const projectContextStore = new ProjectContextStore();

/**
 * Deterministically formats the active project context into clean Markdown
 * for Layer 3 prompt injection (0 LLM tokens).
 */
export function formatProjectContextForPrompt(ctx?: ProjectContext | null): string {
  if (!ctx || !ctx.enabled) return '';
  const hasGlossary = ctx.glossary.length > 0;
  const hasAdrs = ctx.adrs.length > 0;
  if (!hasGlossary && !hasAdrs) return '';

  const parts: string[] = ['### [Project Context: Glossary & Architectural Decisions]'];

  if (hasGlossary) {
    parts.push('#### Project Glossary');
    for (const g of ctx.glossary) {
      const cat = g.category ? ` (${g.category})` : '';
      parts.push(`- **${g.term}**${cat}: ${g.definition}`);
    }
  }

  if (hasAdrs) {
    parts.push('#### Architectural Decision Records (ADRs)');
    for (const [idx, adr] of ctx.adrs.entries()) {
      parts.push(
        `- **[ADR-${idx + 1}] ${adr.title}** (Status: ${adr.status})`,
        `  - Context: ${adr.context}`,
        `  - Decision: ${adr.decision}`,
        `  - Consequences: ${adr.consequences}`
      );
    }
  }

  return parts.join('\n');
}

export interface ExtractedProposals {
  glossaryProposals: Array<{
    term: string;
    definition: string;
    category?: string;
  }>;
  adrProposals: Array<{
    title: string;
    context: string;
    decision: string;
    consequences: string;
    status?: AdrStatus;
  }>;
}

/**
 * Deterministically parses structured proposals emitted by `/grill-with-docs`
 * from markdown code blocks or delimiters (0 LLM tokens).
 */
export function parseProposalBlocks(text: string): ExtractedProposals {
  const result: ExtractedProposals = {
    glossaryProposals: [],
    adrProposals: [],
  };

  if (!text) return result;

  // 1. Match ```proposal:glossary ... ``` or ```json:glossary ... ```
  const glossaryBlockRegex = /```(?:proposal:glossary|json:glossary)\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = glossaryBlockRegex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list) {
        if (item && typeof item.term === 'string' && typeof item.definition === 'string') {
          result.glossaryProposals.push({
            term: item.term.trim(),
            definition: item.definition.trim(),
            category: item.category ? String(item.category).trim() : undefined,
          });
        }
      }
    } catch {
      // Ignore malformed JSON block
    }
  }

  // 2. Match ```proposal:adr ... ``` or ```json:adr ... ```
  const adrBlockRegex = /```(?:proposal:adr|json:adr)\s*([\s\S]*?)```/gi;
  while ((match = adrBlockRegex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list) {
        if (
          item &&
          typeof item.title === 'string' &&
          typeof item.decision === 'string'
        ) {
          result.adrProposals.push({
            title: item.title.trim(),
            context: item.context ? String(item.context).trim() : 'Documented during interactive review.',
            decision: item.decision.trim(),
            consequences: item.consequences ? String(item.consequences).trim() : 'Aligns team and codebase architecture.',
            status: (item.status as AdrStatus) || 'accepted',
          });
        }
      }
    } catch {
      // Ignore malformed JSON block
    }
  }

  return result;
}
