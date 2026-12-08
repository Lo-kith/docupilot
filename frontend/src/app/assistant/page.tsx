"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  FileSpreadsheet,
  FileText,
  MessageSquarePlus,
  Send,
  Trash2,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  aiApi,
  extractApiErrorMessage,
  knowledgeBaseApi,
} from "@/services/api";
import type {
  ChatMessage,
  ConversationItem,
  KnowledgeBaseItem,
} from "@/types/api";

export default function AssistantPage() {
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBaseItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedKbId, setSelectedKbId] = useState("");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSidebarData = useCallback(async () => {
    try {
      const [kbs, convs] = await Promise.all([
        knowledgeBaseApi.list(),
        aiApi.listConversations(),
      ]);
      setKnowledgeBases(kbs);
      setConversations(convs);
      setSelectedKbId((prev) => prev || kbs[0]?.id || "");
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to load AI assistant workspace"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSidebarData();
  }, [loadSidebarData]);

  const handleOpenConversation = async (convId: string) => {
    setErrorMessage(null);
    try {
      const detail = await aiApi.getConversation(convId);
      setActiveConversationId(detail.id);
      setSelectedKbId(detail.knowledgeBaseId);
      setMessages(detail.messages);
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to load conversation"));
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setErrorMessage(null);
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      await aiApi.deleteConversation(convId);
      if (activeConversationId === convId) {
        handleNewConversation();
      }
      await loadSidebarData();
    } catch (error) {
      setErrorMessage(extractApiErrorMessage(error, "Failed to delete conversation"));
    }
  };

  const handleSendQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKbId || !question.trim() || isSending) return;

    const promptText = question.trim();
    setQuestion("");
    setErrorMessage(null);
    setIsSending(true);

    // Optimistically render user turn
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        role: "USER",
        content: promptText,
        createdAt: new Date().toISOString(),
      },
    ]);

    try {
      const result = await aiApi.chat({
        knowledgeBaseId: selectedKbId,
        question: promptText,
        conversationId: activeConversationId ?? undefined,
      });

      setActiveConversationId(result.conversationId);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        result.userMessage,
        result.assistantMessage,
      ]);
      await loadSidebarData();
    } catch (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setErrorMessage(extractApiErrorMessage(error, "AI query failed"));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 min-h-[75vh]">
      {/* Left Sidebar: KB + History */}
      <aside className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col gap-4">
        <button
          type="button"
          onClick={handleNewConversation}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          New Chat
        </button>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            Knowledge Base
          </label>
          <select
            value={selectedKbId}
            onChange={(e) => setSelectedKbId(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs text-slate-900 bg-white"
          >
            <option value="">Select a collection...</option>
            {knowledgeBases.map((kb) => (
              <option key={kb.id} value={kb.id}>
                {kb.name} ({kb.documents.length} docs)
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Conversation History
          </p>
          {isLoading ? (
            <p className="text-xs text-slate-400 py-4">Loading...</p>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No conversations yet.</p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => void handleOpenConversation(conv.id)}
                className={cn(
                  "cursor-pointer rounded-md border px-2.5 py-2 text-xs flex items-start justify-between gap-1.5",
                  activeConversationId === conv.id
                    ? "bg-blue-50 border-blue-300 text-blue-900"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                )}
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{conv.title}</p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {conv.knowledgeBase.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeleteConversation(conv.id);
                  }}
                  className="text-slate-400 hover:text-red-600 shrink-0 p-0.5"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main RAG Chat Area */}
      <section className="lg:col-span-3 bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Grounded RAG Maintenance Assistant
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Answers strictly from indexed manuals &amp; registers with source citations
          </span>
        </div>

        <div className="flex-1 p-5 overflow-y-auto space-y-5 max-h-[60vh]">
          {messages.length === 0 ? (
            <div className="py-16 text-center max-w-md mx-auto space-y-2">
              <Bot className="h-8 w-8 text-blue-600 mx-auto" />
              <p className="text-sm font-medium text-slate-900">
                Ask a technical question about your equipment
              </p>
              <p className="text-xs text-slate-500">
                Example: &ldquo;What is the inspection interval for the main drive motor?&rdquo; or
                &ldquo;When was Pump P-104 last serviced in the register?&rdquo;
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === "USER";
              const citations = msg.citationsJson ?? [];
              const retrieval = msg.retrievalInfoJson;

              return (
                <div key={msg.id} className={cn("flex gap-3", isUser && "justify-end")}>
                  {!isUser && (
                    <div className="h-7 w-7 rounded-md bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                      <Bot className="h-4 w-4 text-blue-600" />
                    </div>
                  )}

                  <div
                    className={cn(
                      "max-w-3xl rounded-lg p-3.5 text-xs leading-relaxed space-y-3",
                      isUser
                        ? "bg-blue-600 text-white"
                        : "bg-slate-50 border border-slate-200 text-slate-800 w-full"
                    )}
                  >
                    {!isUser && retrieval && !retrieval.found_in_documents && (
                      <div className="flex items-center gap-2 rounded bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-800">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        No sufficient evidence found in indexed documents.
                      </div>
                    )}

                    <div className="whitespace-pre-wrap">{msg.content}</div>

                    {!isUser && retrieval && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 text-[11px] text-slate-500">
                        <span>
                          Confidence:{" "}
                          <strong className="text-slate-700 uppercase">
                            {retrieval.confidence}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Retrieved: {retrieval.retrieved_count} passage(s) · Relevant:{" "}
                          {retrieval.relevant_count ?? 0}
                        </span>
                        <span>·</span>
                        <span>Model: {retrieval.llm_model}</span>
                        <span>·</span>
                        <span>
                          Ollama:{" "}
                          {retrieval.ollama_used
                            ? "Connected"
                            : retrieval.found_in_documents
                              ? "Fallback evidence (offline)"
                              : "Not used (insufficient evidence)"}
                        </span>
                      </div>
                    )}

                    {!isUser && citations.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <p className="text-[11px] font-semibold text-slate-600">
                          Source Citations ({citations.length})
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {citations.map((cite) => (
                            <div
                              key={cite.chunk_id}
                              className="rounded border border-slate-200 bg-white p-2.5 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2 font-medium text-slate-900">
                                <span className="flex items-center gap-1 truncate">
                                  {cite.document_type === "PDF" ? (
                                    <FileText className="h-3 w-3 text-blue-600 shrink-0" />
                                  ) : (
                                    <FileSpreadsheet className="h-3 w-3 text-emerald-600 shrink-0" />
                                  )}
                                  [Source {cite.source_index}] {cite.filename}
                                </span>
                                <span className="text-blue-700 shrink-0">
                                  {(cite.score * 100).toFixed(0)}%
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                {cite.document_type === "PDF"
                                  ? `PDF Page ${cite.page_number ?? "-"}`
                                  : `Sheet '${cite.sheet_name ?? "-"}', Row ${cite.row_number ?? "-"}`}
                              </p>
                              <p className="text-slate-600 mt-1 line-clamp-3">{cite.excerpt}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="h-7 w-7 rounded-md bg-slate-200 flex items-center justify-center shrink-0">
                      <User className="h-4 w-4 text-slate-700" />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {errorMessage && (
          <div className="mx-5 mb-2 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {errorMessage}
          </div>
        )}

        <form
          onSubmit={handleSendQuestion}
          className="p-4 border-t border-slate-200 bg-slate-50/50 flex gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              selectedKbId
                ? "Ask a question grounded in the selected Knowledge Base..."
                : "Create and select a Knowledge Base with indexed documents first..."
            }
            disabled={!selectedKbId || isSending}
            className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={!selectedKbId || !question.trim() || isSending}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {isSending ? "Thinking..." : "Send"}
          </button>
        </form>
      </section>
    </div>
  );
}
