/**
 * Deterministic Knowledge Base & RAG Index Store
 *
 * Supports:
 *  - Document upload / manual indexing (Markdown, TXT, CSV, PDF text)
 *  - Direct ingestion of crawled websites from Phase 2 Zero-Token Spider
 *  - Deterministic BM25 / keyword chunk retrieval
 *  - Source provenance and chunk inspection
 */

export interface RagChunk {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  metadata?: Record<string, string>;
}

export interface RagDocument {
  id: string;
  title: string;
  sourceType: 'file' | 'crawled_url' | 'manual';
  sourceUrl?: string;
  mimeType: string;
  totalChunks: number;
  totalTokens: number;
  createdAt: number;
  updatedAt: number;
  chunks: RagChunk[];
}

export interface RagSearchResult {
  chunk: RagChunk;
  documentTitle: string;
  sourceType: 'file' | 'crawled_url' | 'manual';
  sourceUrl?: string;
  score: number;
}

const RAG_STORAGE_KEY = 'parsa_rag_documents_v1';

export class RagStore {
  private memoryDocs: RagDocument[] = [];

  constructor() {
    this.initSampleDocsIfEmpty();
  }

  private readDocs(): RagDocument[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(RAG_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      } catch {
        // fallback
      }
    }
    return this.memoryDocs;
  }

  private writeDocs(docs: RagDocument[]): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(RAG_STORAGE_KEY, JSON.stringify(docs));
        return;
      } catch {
        // fallback
      }
    }
    this.memoryDocs = docs;
  }

  private initSampleDocsIfEmpty(): void {
    const existing = this.readDocs();
    if (existing.length === 0) {
      const sample: RagDocument = {
        id: 'doc-arch-01',
        title: "Parsa's AI Assistant Architecture & cuOpt Solver Guide",
        sourceType: 'manual',
        mimeType: 'text/markdown',
        totalChunks: 2,
        totalTokens: 520,
        createdAt: Date.now() - 86400000 * 2,
        updatedAt: Date.now() - 86400000 * 2,
        chunks: [
          {
            id: 'chunk-01',
            documentId: 'doc-arch-01',
            chunkIndex: 0,
            content:
              'Parsa\'s AI Assistant is built upon a 5-phase zero-timeout modular pipeline combining OrcaRouter, Gemini 2.5 Pro, and NVIDIA cuOpt. All reasoning models wait patient-indefinitely without abort timeouts.',
            tokenCount: 260,
          },
          {
            id: 'chunk-02',
            documentId: 'doc-arch-01',
            chunkIndex: 1,
            content:
              'Zero-Token Spider Web Crawler extracts clean Readability text, calculates BM25 relevancy scores, and reduces LLM token consumption by up to 85% via deterministic chunk compression.',
            tokenCount: 260,
          },
        ],
      };
      this.writeDocs([sample]);
    }
  }

  listDocuments(): RagDocument[] {
    return this.readDocs();
  }

  getDocument(id: string): RagDocument | null {
    return this.readDocs().find((d) => d.id === id) ?? null;
  }

  addDocument(
    title: string,
    content: string,
    sourceType: 'file' | 'crawled_url' | 'manual' = 'manual',
    sourceUrl?: string,
    mimeType = 'text/plain'
  ): RagDocument {
    const chunks = this.chunkText(content);
    const now = Date.now();
    const docId = `doc_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const ragChunks: RagChunk[] = chunks.map((c, idx) => ({
      id: `${docId}_chk_${idx}`,
      documentId: docId,
      chunkIndex: idx,
      content: c,
      tokenCount: Math.ceil(c.length / 4),
    }));

    const doc: RagDocument = {
      id: docId,
      title: title.trim(),
      sourceType,
      sourceUrl,
      mimeType,
      totalChunks: ragChunks.length,
      totalTokens: ragChunks.reduce((acc, c) => acc + c.tokenCount, 0),
      createdAt: now,
      updatedAt: now,
      chunks: ragChunks,
    };

    const docs = this.readDocs();
    docs.unshift(doc);
    this.writeDocs(docs);
    return doc;
  }

  /**
   * Directly ingests crawled webpage markdown into RAG
   */
  importCrawledPage(url: string, title: string, markdownContent: string): RagDocument {
    return this.addDocument(
      title || url,
      markdownContent,
      'crawled_url',
      url,
      'text/markdown'
    );
  }

  deleteDocument(id: string): boolean {
    const docs = this.readDocs();
    const filtered = docs.filter((d) => d.id !== id);
    if (filtered.length !== docs.length) {
      this.writeDocs(filtered);
      return true;
    }
    return false;
  }

  /**
   * Deterministic BM25 / Keyword Retrieval across all chunks
   */
  search(query: string, topK = 4): RagSearchResult[] {
    if (!query.trim()) return [];
    const queryTerms = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 1);

    const docs = this.readDocs();
    const results: RagSearchResult[] = [];

    for (const doc of docs) {
      for (const chunk of doc.chunks) {
        const textLower = chunk.content.toLowerCase();
        let matches = 0;
        for (const term of queryTerms) {
          if (textLower.includes(term)) {
            matches++;
          }
        }
        if (matches > 0) {
          const score = (matches / queryTerms.length) * 10;
          results.push({
            chunk,
            documentTitle: doc.title,
            sourceType: doc.sourceType,
            sourceUrl: doc.sourceUrl,
            score,
          });
        }
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }

  private chunkText(text: string, maxChunkChars = 800, overlap = 100): string[] {
    const trimmed = text.trim();
    if (!trimmed) return [];
    if (trimmed.length <= maxChunkChars) return [trimmed];

    const chunks: string[] = [];
    let start = 0;
    while (start < trimmed.length) {
      let end = start + maxChunkChars;
      if (end < trimmed.length) {
        // Find natural newline or period boundary
        const lastNewline = trimmed.lastIndexOf('\n', end);
        if (lastNewline > start + maxChunkChars / 2) {
          end = lastNewline;
        } else {
          const lastPeriod = trimmed.lastIndexOf('. ', end);
          if (lastPeriod > start + maxChunkChars / 2) {
            end = lastPeriod + 1;
          }
        }
      }
      chunks.push(trimmed.slice(start, end).trim());
      start = end - overlap;
      if (start >= trimmed.length - overlap) break;
    }
    return chunks;
  }
}

export const ragStore = new RagStore();
