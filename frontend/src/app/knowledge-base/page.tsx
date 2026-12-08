"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Database,
  FileText,
  Layers,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  documentsApi,
  extractApiErrorMessage,
  knowledgeBaseApi,
} from "@/services/api";
import type {
  DocumentItem,
  KnowledgeBaseDetail,
  KnowledgeBaseItem,
  SemanticSearchResult,
} from "@/types/api";

export default function KnowledgeBasePage() {
  const [collections, setCollections] = useState<KnowledgeBaseItem[]>([]);
  const [selectedKb, setSelectedKb] = useState<KnowledgeBaseDetail | null>(null);
  const [processedDocs, setProcessedDocs] = useState<DocumentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [attachDocId, setAttachDocId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SemanticSearchResult[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadAll = useCallback(async (keepSelectedId?: string) => {
    try {
      const [kbList, docs] = await Promise.all([knowledgeBaseApi.list(), documentsApi.list()]);
      setCollections(kbList);
      setProcessedDocs(docs.filter((d) => d.status === "PROCESSED"));

      const targetId = keepSelectedId ?? kbList[0]?.id;
      if (targetId) {
        const detail = await knowledgeBaseApi.get(targetId);
        setSelectedKb(detail);
      } else {
        setSelectedKb(null);
      }
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to load knowledge bases"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSelectKb = async (kbId: string) => {
    setErrorMessage(null);
    setSearchResults([]);
    try {
      const detail = await knowledgeBaseApi.get(kbId);
      setSelectedKb(detail);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Unable to load collection details"));
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const created = await knowledgeBaseApi.create({
        name: newName.trim(),
        description: newDescription.trim() || undefined,
      });
      setNewName("");
      setNewDescription("");
      setSuccessMessage(`Created collection '${created.name}'.`);
      await loadAll(created.id);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to create knowledge base"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAttachDocument = async () => {
    if (!selectedKb || !attachDocId) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await knowledgeBaseApi.attachDocument(selectedKb.id, attachDocId);
      setAttachDocId("");
      setSuccessMessage("Document embedded and indexed in ChromaDB.");
      await loadAll(selectedKb.id);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to index document"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDetachDocument = async (docId: string) => {
    if (!selectedKb) return;
    setErrorMessage(null);
    try {
      await knowledgeBaseApi.detachDocument(selectedKb.id, docId);
      setSuccessMessage("Document removed from collection.");
      await loadAll(selectedKb.id);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to detach document"));
    }
  };

  const handleDeleteCollection = async (kbId: string) => {
    setErrorMessage(null);
    try {
      await knowledgeBaseApi.remove(kbId);
      setSuccessMessage("Knowledge base deleted.");
      await loadAll();
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to delete collection"));
    }
  };

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKb || !searchQuery.trim()) return;
    setIsSearching(true);
    setErrorMessage(null);
    try {
      const res = await knowledgeBaseApi.search(selectedKb.id, searchQuery.trim());
      setSearchResults(res.results);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Semantic search failed"));
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div className="rounded-md bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div className="rounded-md bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-700">
          {successMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Create + Collections */}
        <div className="space-y-4">
          <form
            onSubmit={handleCreateCollection}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-slate-900">Create Knowledge Base</h2>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Plant A Compressors"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Description (optional)"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 text-white py-2 text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Collection
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-1">
              Collections ({collections.length})
            </h3>
            {isLoading ? (
              <p className="text-xs text-slate-500 py-4 text-center">Loading...</p>
            ) : collections.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No collections yet. Create one above.
              </p>
            ) : (
              collections.map((kb) => (
                <div
                  key={kb.id}
                  onClick={() => void handleSelectKb(kb.id)}
                  className={cn(
                    "cursor-pointer rounded-md border p-3 transition-colors flex items-start justify-between gap-2",
                    selectedKb?.id === kb.id
                      ? "bg-blue-50/70 border-blue-300"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Database className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                      <p className="text-xs font-semibold text-slate-900 truncate">{kb.name}</p>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {kb.documents.length} doc(s) · {kb.embeddingModel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteCollection(kb.id);
                    }}
                    className="p-1 rounded text-slate-400 hover:text-red-600"
                    title="Delete collection"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Selected Collection Details + Semantic Search */}
        <div className="lg:col-span-2 space-y-6">
          {!selectedKb ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-500">
              Select or create a Knowledge Base collection to index documents and search chunks.
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">{selectedKb.name}</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedKb.description || "Vector-indexed collection"} · Provider:{" "}
                      <span className="font-mono">{selectedKb.embeddingProvider}</span> (
                      {selectedKb.embeddingModel})
                    </p>
                  </div>
                </div>

                {/* Attach Processed Document */}
                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
                  <select
                    value={attachDocId}
                    onChange={(e) => setAttachDocId(e.target.value)}
                    className="flex-1 min-w-[220px] rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
                  >
                    <option value="">Select a processed document to index...</option>
                    {processedDocs.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.originalName} ({doc.documentType} · {doc.chunkCount} chunks)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleAttachDocument()}
                    disabled={!attachDocId || isSubmitting}
                    className="px-4 py-2 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
                  >
                    {isSubmitting ? "Indexing..." : "Embed & Index Document"}
                  </button>
                </div>

                {/* Indexed Documents */}
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">
                    Indexed Documents ({selectedKb.documents.length})
                  </h4>
                  {selectedKb.documents.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No documents indexed in this collection yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                      {selectedKb.documents.map((link) => (
                        <div
                          key={link.id}
                          className="px-3 py-2.5 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <FileText className="h-3.5 w-3.5 text-blue-600" />
                            <span className="font-medium text-slate-900">
                              {link.document.originalName}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {link.indexedChunkCount} vectors indexed
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDetachDocument(link.documentId)}
                            className="text-red-600 hover:underline text-[11px]"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Semantic Search */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Semantic Search</h3>
                <form onSubmit={handleSemanticSearch} className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search equipment specs, inspection intervals, or maintenance rows..."
                    className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={isSearching || !searchQuery.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {isSearching ? "Searching..." : "Search"}
                  </button>
                </form>

                {searchResults.length > 0 && (
                  <div className="space-y-2.5">
                    {searchResults.map((res) => (
                      <div
                        key={res.chunk_id}
                        className="rounded-md border border-slate-200 p-3 bg-slate-50/70 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-slate-900">{res.filename}</span>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-600">
                              {res.document_type === "PDF"
                                ? `Page ${res.page_number ?? "-"}`
                                : `Sheet ${res.sheet_name ?? "-"}, Row ${res.row_number ?? "-"}`}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[11px] font-medium text-blue-700">
                              Score: {(res.score * 100).toFixed(1)}%
                            </span>
                          </div>
                        </div>
                        <p className="text-slate-700 whitespace-pre-wrap">{res.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Chunk Metadata Inspector */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-blue-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Indexed Chunk Metadata ({selectedKb.indexedChunks.length})
                  </h3>
                </div>
                {selectedKb.indexedChunks.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Index a processed document to inspect ChromaDB chunks and metadata.
                  </p>
                ) : (
                  <div className="max-h-72 overflow-y-auto space-y-2">
                    {selectedKb.indexedChunks.slice(0, 20).map((chunk) => (
                      <div
                        key={chunk.chunk_id}
                        className="rounded border border-slate-200 p-2.5 text-xs bg-slate-50"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 mb-1">
                          <span className="font-mono">{chunk.chunk_id}</span>
                          <span>
                            {chunk.filename} ·{" "}
                            {chunk.page_number
                              ? `Page ${chunk.page_number}`
                              : `Sheet ${chunk.sheet_name ?? "-"} Row ${chunk.row_number ?? "-"}`}
                          </span>
                        </div>
                        <p className="text-slate-700 line-clamp-3">{chunk.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
