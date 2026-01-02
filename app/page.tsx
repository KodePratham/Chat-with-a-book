"use client";

import { useState, DragEvent, useCallback, useRef, useEffect } from "react";
import { extractTextFromPDF, splitTextIntoChunks } from "../lib/pdfUtils";
import { PDFChunk, ChatMessage } from "../lib/types";
import { embedPDFToVoy, EmbeddingProgress, searchVoy } from "../lib/embeddingStore";
import { streamChatResponse } from "../lib/chatUtils";

interface EmbeddingState {
  isEmbedding: boolean;
  isEmbedded: boolean;
  progress: EmbeddingProgress | null;
  serializedIndex: string | null;
  chunks: PDFChunk[];
  error: string | null;
}

export default function Home() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [hfApiKey, setHfApiKey] = useState<string>("");
  const [isConfigured, setIsConfigured] = useState(false);
  const [embeddingState, setEmbeddingState] = useState<EmbeddingState>({
    isEmbedding: false,
    isEmbedded: false,
    progress: null,
    serializedIndex: null,
    chunks: [],
    error: null,
  });
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [currentMessage, setCurrentMessage] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatMessages]);

  const handleEmbedPDF = useCallback(async () => {
    if (!pdfFile) return;

    if (!hfApiKey || hfApiKey.trim() === "") {
      setEmbeddingState((prev) => ({
        ...prev,
        error: "Please enter your Hugging Face API key",
      }));
      return;
    }

    setEmbeddingState((prev) => ({
      ...prev,
      isEmbedding: true,
      isEmbedded: false,
      error: null,
      progress: {
        current: 0,
        total: 0,
        status: "loading-model",
        message: "Extracting text from PDF...",
      },
    }));

    try {
      // Extract text from PDF
      const text = await extractTextFromPDF(pdfFile);

      // Split into chunks
      const chunks = splitTextIntoChunks(text, 500, 50);

      if (chunks.length === 0) {
        throw new Error("No text content found in PDF");
      }

      // Embed and store in Voy
      const result = await embedPDFToVoy(pdfFile, chunks, hfApiKey, (progress) => {
        setEmbeddingState((prev) => ({ ...prev, progress }));
      });

      setEmbeddingState({
        isEmbedding: false,
        isEmbedded: true,
        progress: null,
        serializedIndex: result.serializedIndex,
        chunks: result.chunks as unknown as PDFChunk[],
        error: null,
      });
    } catch (error) {
      setEmbeddingState((prev) => ({
        ...prev,
        isEmbedding: false,
        isEmbedded: false,
        error: error instanceof Error ? error.message : "Failed to embed PDF",
        progress: null,
      }));
    }
  }, [pdfFile, hfApiKey]);

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type === "application/pdf") {
      setPdfFile(file);
    } else {
      alert("Please drop a valid PDF file.");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setPdfFile(file);
  };

  const handleSendMessage = async () => {
    if (!currentMessage.trim() || !embeddingState.isEmbedded || isGenerating) {
      return;
    }

    const userMessage: ChatMessage = {
      role: "user",
      content: currentMessage.trim(),
      timestamp: Date.now(),
    };

    setChatMessages((prev) => [...prev, userMessage]);
    setCurrentMessage("");
    setIsGenerating(true);

    try {
      // Create a temporary assistant message that we'll update with streaming content
      const assistantMessageId = Date.now();
      const assistantMessage: ChatMessage = {
        role: "assistant",
        content: "",
        timestamp: assistantMessageId,
      };

      setChatMessages((prev) => [...prev, assistantMessage]);

      let fullResponse = "";
      const { relevantChunks } = await streamChatResponse(
        userMessage.content,
        hfApiKey,
        chatMessages,
        (chunk) => {
          fullResponse += chunk;
          setChatMessages((prev) => {
            const newMessages = [...prev];
            const lastMessage = newMessages[newMessages.length - 1];
            if (lastMessage && lastMessage.role === "assistant") {
              lastMessage.content = fullResponse;
            }
            return newMessages;
          });
        }
      );

      // Update the final message with relevant chunks
      setChatMessages((prev) => {
        const newMessages = [...prev];
        const lastMessage = newMessages[newMessages.length - 1];
        if (lastMessage && lastMessage.role === "assistant") {
          lastMessage.relevantChunks = relevantChunks;
        }
        return newMessages;
      });
    } catch (error) {
      const errorMessage: ChatMessage = {
        role: "assistant",
        content: `Error: ${error instanceof Error ? error.message : "Failed to generate response"}`,
        timestamp: Date.now(),
      };
      setChatMessages((prev) => {
        // Replace the last assistant message with error
        const newMessages = [...prev];
        if (newMessages[newMessages.length - 1]?.role === "assistant") {
          newMessages[newMessages.length - 1] = errorMessage;
        } else {
          newMessages.push(errorMessage);
        }
        return newMessages;
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  if (!isConfigured) {
    return (
      <main className="flex min-h-screen items-center justify-center p-4">
        <div className="mac-window w-full max-w-md">
          <div className="brushed-metal h-8 flex items-center px-4 border-b border-slate-400">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[#ff5f56] border border-[#e0443e]"></div>
              <div className="w-3 h-3 rounded-full bg-[#ffbd2e] border border-[#dea123]"></div>
              <div className="w-3 h-3 rounded-full bg-[#27c93f] border border-[#1aab29]"></div>
            </div>
            <span className="flex-1 text-center text-xs font-bold text-slate-600 mr-10">
              PDF Import Assistant
            </span>
          </div>

          <div className="p-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="text-5xl drop-shadow-md">📂</div>
              <h1 className="text-xl font-bold text-slate-700">
                Load your Book
              </h1>
              <p className="text-xs text-slate-500 uppercase tracking-widest">
                Drag & Drop to Begin
              </p>
            </div>

            {/* Hugging Face API Key Input */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-600">
                🤗 Hugging Face API Key
              </label>
              <input
                type="password"
                value={hfApiKey}
                onChange={(e) => setHfApiKey(e.target.value)}
                placeholder="hf_xxxxxxxxxxxxxxxxxx"
                className="mac-input w-full text-sm"
              />
              <p className="text-[10px] text-slate-500">
                Get your free API key from{" "}
                <a
                  href="https://huggingface.co/settings/tokens"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 underline hover:text-blue-800"
                >
                  huggingface.co/settings/tokens
                </a>
              </p>
            </div>

            <div
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              className="mac-recessed group relative flex h-40 flex-col items-center justify-center border-2 border-dashed border-slate-400 transition-colors hover:bg-slate-200"
            >
              <input
                type="file"
                accept=".pdf"
                onChange={handleFileChange}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              {pdfFile ? (
                <div className="text-center">
                  <span className="text-3xl">📄</span>
                  <p className="mt-2 text-xs font-bold text-blue-600 truncate max-w-[200px]">
                    {pdfFile.name}
                  </p>
                </div>
              ) : (
                <div className="text-center opacity-40 group-hover:opacity-60">
                  <span className="text-3xl">📥</span>
                  <p className="mt-2 text-[10px] font-bold text-slate-600">
                    DROP PDF HERE
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-center gap-4 pt-2">
              <button
                onClick={() => {
                  setPdfFile(null);
                  setHfApiKey("");
                }}
                className="aqua-button !from-slate-300 !to-slate-500 !text-slate-800"
              >
                Clear
              </button>
              <button
                disabled={!pdfFile || !hfApiKey.trim()}
                onClick={() => pdfFile && hfApiKey.trim() && setIsConfigured(true)}
                className={`aqua-button ${!pdfFile || !hfApiKey.trim() ? "opacity-50 grayscale cursor-not-allowed" : ""}`}
              >
                Initialize
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="flex w-64 flex-col brushed-metal border-r border-slate-400">
        <div className="h-12 flex items-center px-6 border-b border-slate-400">
          <span className="text-sm font-bold text-slate-700">📖 Library</span>
        </div>
        <div className="flex-1 p-4 space-y-4">
          {/* PDF Card */}
          <div className="w-full rounded-lg border border-slate-400 bg-white/80 p-3 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="text-xl">📄</span>
              <div className="overflow-hidden flex-1">
                <p className="text-[10px] font-bold text-slate-700 truncate">
                  {pdfFile?.name}
                </p>
                <p className="text-[8px] text-slate-500 uppercase">Current Volume</p>
              </div>
            </div>
          </div>

          {/* Embedding Status Card */}
          <div className="w-full rounded-lg border border-slate-400 bg-white/80 p-3 shadow-sm">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                {embeddingState.isEmbedded ? (
                  <>
                    <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_5px_#22c55e] animate-pulse"></div>
                    <span className="text-[10px] font-bold text-green-600">EMBEDDED</span>
                  </>
                ) : embeddingState.isEmbedding ? (
                  <>
                    <div className="w-2 h-2 rounded-full bg-amber-500 shadow-[0_0_5px_#f59e0b] animate-pulse"></div>
                    <span className="text-[10px] font-bold text-amber-600">PROCESSING</span>
                  </>
                ) : embeddingState.error ? (
                  <>
                    <div className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_5px_#ef4444]"></div>
                    <span className="text-[10px] font-bold text-red-600">ERROR</span>
                  </>
                ) : (
                  <>
                    <div className="w-2 h-2 rounded-full bg-slate-400"></div>
                    <span className="text-[10px] font-bold text-slate-500">NOT EMBEDDED</span>
                  </>
                )}
              </div>

              {embeddingState.isEmbedded && (
                <p className="text-[9px] text-slate-500">
                  ✓ {embeddingState.chunks.length} chunks indexed in Voy
                </p>
              )}

              {embeddingState.error && (
                <p className="text-[9px] text-red-500">{embeddingState.error}</p>
              )}

              {!embeddingState.isEmbedded && !embeddingState.isEmbedding && (
                <button
                  onClick={handleEmbedPDF}
                  className="w-full aqua-button text-[10px] py-1"
                >
                  🧠 Embed Document
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="p-4 border-t border-slate-400 space-y-2">
          {chatMessages.length > 0 && (
            <button
              onClick={() => setChatMessages([])}
              className="w-full text-xs font-bold text-slate-600 hover:text-amber-600 mb-2"
            >
              🧹 Clear Chat
            </button>
          )}
          <button
            onClick={() => {
              setIsConfigured(false);
              setHfApiKey("");
              setChatMessages([]);
              setEmbeddingState({
                isEmbedding: false,
                isEmbedded: false,
                progress: null,
                serializedIndex: null,
                chunks: [],
                error: null,
              });
            }}
            className="text-xs font-bold text-slate-600 hover:text-blue-600"
          >
            🚪 Eject Document
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <section className="flex flex-1 flex-col bg-white">
        <header className="h-12 flex items-center justify-between px-8 brushed-metal border-b border-slate-400">
          <h2 className="text-xs font-bold text-slate-600 italic">
            {pdfFile?.name || "Untitled Document"}
          </h2>
          <div className="flex items-center gap-2">
            {embeddingState.isEmbedded ? (
              <>
                <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_5px_#22c55e]"></div>
                <span className="text-[10px] font-bold text-green-600 uppercase">
                  Voy Indexed
                </span>
              </>
            ) : (
              <>
                <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_5px_#3b82f6]"></div>
                <span className="text-[10px] font-bold text-slate-500 uppercase">
                  Aqua Active
                </span>
              </>
            )}
          </div>
        </header>

        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#f5f5f5] overflow-y-auto">
          {embeddingState.isEmbedding && embeddingState.progress ? (
            /* Embedding Progress View */
            <div className="max-w-md w-full space-y-6">
              <div className="text-6xl animate-bounce">🧠</div>
              <h3 className="text-lg font-bold text-slate-700">
                Embedding Document
              </h3>
              <div className="mac-recessed p-4 space-y-3">
                <p className="text-sm text-slate-600">
                  {embeddingState.progress.message}
                </p>
                {embeddingState.progress.total > 0 && (
                  <>
                    <div className="w-full bg-slate-300 rounded-full h-3 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-400 to-blue-600 transition-all duration-300"
                        style={{
                          width: `${(embeddingState.progress.current / embeddingState.progress.total) * 100}%`,
                        }}
                      ></div>
                    </div>
                    <p className="text-xs text-slate-500">
                      {embeddingState.progress.current} / {embeddingState.progress.total} chunks
                    </p>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Using Hugging Face API with EmbeddingGemma-300M
              </p>
            </div>
          ) : embeddingState.isEmbedded && chatMessages.length === 0 ? (
            /* Ready to Chat View */
            <div className="max-w-sm space-y-4">
              <div className="text-7xl">✅</div>
              <h3 className="text-lg font-bold text-green-700">
                Document Ready!
              </h3>
              <div className="mac-recessed p-4 space-y-2 text-left">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Chunks indexed:</span>
                  <span className="font-bold text-slate-800">{embeddingState.chunks.length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Chat model:</span>
                  <span className="font-bold text-blue-600">Gemma-2-2B-IT</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Embedding model:</span>
                  <span className="font-bold text-slate-800">EmbeddingGemma-300M</span>
                </div>
              </div>
              <p className="text-sm text-slate-500 leading-relaxed">
                Your document is ready! Start asking questions in the chat below.
              </p>
            </div>
          ) : embeddingState.isEmbedded && chatMessages.length > 0 ? (
            /* Chat Messages View */
            <div className="w-full max-w-4xl h-full flex flex-col">
              <div className="flex-1 overflow-y-auto space-y-4 pb-4">
                {chatMessages.map((message, idx) => (
                  <div
                    key={idx}
                    className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-lg p-4 ${
                        message.role === "user"
                          ? "bg-blue-500 text-white"
                          : "bg-white border border-slate-300 text-slate-800"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span className="text-lg">
                          {message.role === "user" ? "👤" : "🤖"}
                        </span>
                        <div className="flex-1">
                          <p className="text-sm leading-relaxed whitespace-pre-wrap">
                            {message.content || (isGenerating && idx === chatMessages.length - 1 ? "Thinking..." : "")}
                          </p>
                          {message.relevantChunks && message.relevantChunks.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-slate-200">
                              <p className="text-xs text-slate-500 font-bold mb-2">
                                📚 Sources: {message.relevantChunks.length} relevant chunks
                              </p>
                              <div className="space-y-1">
                                {message.relevantChunks.map((chunk, cidx) => (
                                  <div key={cidx} className="text-xs text-slate-600 bg-slate-50 p-2 rounded">
                                    <span className="font-bold">Page {chunk.page}:</span>{" "}
                                    {chunk.text.substring(0, 100)}...
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          <p className="text-[10px] text-slate-400 mt-2">
                            {new Date(message.timestamp).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            </div>
          ) : (
            /* Default View */
            <div className="max-w-sm space-y-4">
              <div className="text-7xl opacity-80">🖥️</div>
              <h3 className="text-lg font-bold text-slate-700">
                Ready for Processing
              </h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                Click &quot;Embed Document&quot; in the sidebar to create vector embeddings for semantic search.
              </p>
            </div>
          )}
        </div>

        <div className="p-6 brushed-metal border-t border-slate-400">
          <div className="mx-auto max-w-3xl flex gap-3">
            <input
              type="text"
              value={currentMessage}
              onChange={(e) => setCurrentMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={embeddingState.isEmbedded ? "Ask a question about your document..." : "Embed document first to enable chat..."}
              disabled={!embeddingState.isEmbedded || isGenerating}
              className={`mac-input flex-1 ${!embeddingState.isEmbedded || isGenerating ? "opacity-50" : ""}`}
            />
            <button 
              onClick={handleSendMessage}
              disabled={!embeddingState.isEmbedded || !currentMessage.trim() || isGenerating}
              className={`aqua-button ${!embeddingState.isEmbedded || !currentMessage.trim() || isGenerating ? "opacity-50 grayscale cursor-not-allowed" : ""}`}
            >
              {isGenerating ? "..." : "Send"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
