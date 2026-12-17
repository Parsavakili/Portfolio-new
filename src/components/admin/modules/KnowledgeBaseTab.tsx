import React, { useState } from 'react';
import {
  Database,
  FileText,
  Globe,
  Layers,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ragStore,
  type RagDocument,
  type RagSearchResult,
} from '../../../services/rag/ragStore';

interface KnowledgeBaseTabProps {
  isRtl: boolean;
  canEdit: boolean;
}

export const KnowledgeBaseTab: React.FC<KnowledgeBaseTabProps> = ({
  isRtl,
  canEdit,
}) => {
  const [docs, setDocs] = useState<RagDocument[]>(() => ragStore.listDocuments());
  const [selectedDocId, setSelectedDocId] = useState<string | null>(docs[0]?.id || null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<RagSearchResult[]>([]);

  // New Document modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newSourceType, setNewSourceType] = useState<'manual' | 'crawled_url'>('manual');
  const [newUrl, setNewUrl] = useState('');

  const selectedDoc = docs.find((d) => d.id === selectedDocId) || null;

  const handleSearch = () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const res = ragStore.search(searchQuery, 5);
    setSearchResults(res);
  };

  const handleCreateDocument = () => {
    if (!newTitle.trim() || !newContent.trim() || !canEdit) return;
    const created = ragStore.addDocument(
      newTitle,
      newContent,
      newSourceType,
      newSourceType === 'crawled_url' ? newUrl : undefined,
      'text/markdown'
    );
    setDocs(ragStore.listDocuments());
    setSelectedDocId(created.id);
    setShowAddModal(false);
    setNewTitle('');
    setNewContent('');
    setNewUrl('');
  };

  const handleDeleteDocument = (id: string) => {
    if (!canEdit) return;
    ragStore.deleteDocument(id);
    const updated = ragStore.listDocuments();
    setDocs(updated);
    if (selectedDocId === id) {
      setSelectedDocId(updated[0]?.id || null);
    }
  };

  return (
    <div className="space-y-6 text-slate-200">
      {/* Header with Search and Add buttons */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Database className="h-4 w-4 text-cyan-400" />
            <span>{isRtl ? 'پایگاه دانش قطعی و ایندکس RAG' : 'Deterministic Knowledge Base & RAG Index'}</span>
          </h3>
          <p className="text-xs text-slate-400">
            {isRtl
              ? 'اسناد متنی، گزارش‌ها و صفحات وب استخراج‌شده توسط خزنده جهت بازیابی با BM25 بدون توکن LLM.'
              : 'Indexed documents, research papers, and crawled URLs for 0-token BM25 retrieval.'}
          </p>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md hover:bg-cyan-500 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isRtl ? 'افزودن سند یا صفحه وب' : 'Add Document / Crawl'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Search Harness */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/40 p-4 space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              aria-label={isRtl ? 'جستجو در پایگاه دانش' : 'Search the knowledge base'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder={isRtl ? 'تست بازیابی قطعی BM25 در اسناد پایگاه دانش...' : 'Test deterministic BM25 chunk retrieval across documents...'}
              className="w-full rounded-xl border border-white/10 bg-slate-950/80 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleSearch}
            className="rounded-xl border border-white/10 bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
          >
            {isRtl ? 'جستجو' : 'Search RAG'}
          </button>
        </div>

        {searchResults.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-white/5">
            <div className="text-[11px] font-bold text-cyan-300">
              {searchResults.length} {isRtl ? 'چانک مرتبط یافت شد' : 'Relevant Chunks Retrieved'}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchResults.map((res, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-cyan-500/20 bg-slate-950/60 p-3 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-white truncate max-w-[200px]">
                      {res.documentTitle}
                    </span>
                    <span className="font-mono text-cyan-300">Score: {res.score.toFixed(1)}</span>
                  </div>
                  <p className="text-[11px] text-slate-300 italic line-clamp-3">
                    "{res.chunk.content}"
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Grid: Document List & Chunk Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Document List */}
        <div className="lg:col-span-5 space-y-2">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
            {isRtl ? 'اسناد و منابع ذخیره شده' : 'Indexed Documents & Sources'}
          </h4>
          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {docs.map((doc) => {
              const isSelected = doc.id === selectedDoc?.id;
              return (
                <div key={doc.id} className="flex items-stretch gap-2">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`min-w-0 flex-1 rounded-xl border p-3 text-start transition-all ${
                      isSelected
                        ? 'border-cyan-400/70 bg-cyan-950/30 shadow-md'
                        : 'border-white/10 bg-slate-900/40 hover:border-white/20'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {doc.sourceType === 'crawled_url' ? (
                          <Globe className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-white truncate">{doc.title}</span>
                      </div>
                      {doc.sourceUrl && (
                        <span className="block text-[10px] text-slate-400 font-mono truncate">{doc.sourceUrl}</span>
                      )}
                      <span className="flex items-center gap-3 text-[10px] text-slate-400 font-mono">
                        <span>{doc.totalChunks} chunks</span>
                        <span>~{doc.totalTokens} tokens</span>
                      </span>
                    </div>
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDocument(doc.id)}
                      aria-label={isRtl ? `حذف سند ${doc.title}` : `Delete document ${doc.title}`}
                      className="self-start rounded-lg p-2 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Chunk & Provenance Inspector */}
        <div className="lg:col-span-7 space-y-3 rounded-2xl border border-white/10 bg-slate-900/50 p-5">
          {selectedDoc ? (
            <>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    <Layers className="h-4 w-4 text-cyan-400" />
                    <span>{selectedDoc.title}</span>
                  </h4>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                    ID: {selectedDoc.id} • Indexed: {new Date(selectedDoc.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
                  {selectedDoc.chunks.length} Chunks
                </span>
              </div>

              <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                {selectedDoc.chunks.map((chk) => (
                  <div
                    key={chk.id}
                    className="rounded-xl border border-white/5 bg-slate-950/70 p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 border-b border-white/5 pb-1">
                      <span>Chunk #{chk.chunkIndex + 1} ({chk.id})</span>
                      <span className="text-cyan-400">~{chk.tokenCount} tokens</span>
                    </div>
                    <p className="text-slate-200 text-[11px] leading-relaxed whitespace-pre-wrap font-sans">
                      {chk.content}
                    </p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-xs text-slate-500">
              {isRtl ? 'هیچ سندی انتخاب نشده است.' : 'Select a document to inspect chunks and provenance.'}
            </div>
          )}
        </div>
      </div>

      {/* Add Document Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Upload className="h-4 w-4 text-cyan-400" />
              <span>{isRtl ? 'افزودن سند به پایگاه دانش' : 'Ingest Document into Knowledge Base'}</span>
            </h3>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  {isRtl ? 'نوع منبع' : 'Source Type'}
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setNewSourceType('manual')}
                    className={`flex-1 py-1.5 rounded-xl border text-xs font-semibold ${
                      newSourceType === 'manual'
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/10 text-slate-400'
                    }`}
                  >
                    Manual / Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewSourceType('crawled_url')}
                    className={`flex-1 py-1.5 rounded-xl border text-xs font-semibold ${
                      newSourceType === 'crawled_url'
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/10 text-slate-400'
                    }`}
                  >
                    Crawled Website
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="knowledge-document-title" className="text-[11px] font-semibold text-slate-300 block mb-1">
                  {isRtl ? 'عنوان سند' : 'Document Title'}
                </label>
                <input
                  id="knowledge-document-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. cuOpt MILP Technical Guide"
                  className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-white"
                />
              </div>

              {newSourceType === 'crawled_url' && (
                <div>
                  <label htmlFor="knowledge-target-url" className="text-[11px] font-semibold text-slate-300 block mb-1">
                    Target URL
                  </label>
                  <input
                    id="knowledge-target-url"
                    type="url"
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-white font-mono"
                  />
                </div>
              )}

              <div>
                <label htmlFor="knowledge-document-content" className="text-[11px] font-semibold text-slate-300 block mb-1">
                  {isRtl ? 'متن سند یا محتوای استخراج‌شده' : 'Document Text Content'}
                </label>
                <textarea
                  id="knowledge-document-content"
                  rows={6}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Paste Markdown or text content to automatically chunk and index..."
                  className="w-full rounded-xl border border-white/10 bg-slate-950 p-3 text-white font-sans"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-white/10 px-3.5 py-1.5 text-slate-400 hover:text-white"
              >
                {isRtl ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleCreateDocument}
                disabled={!newTitle.trim() || !newContent.trim()}
                className="rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-semibold px-4 py-1.5"
              >
                {isRtl ? 'ایندکس قطعی سند' : 'Index Document'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
