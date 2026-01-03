export interface PDFChunk {
  id: string;
  text: string;
  page: number;
  startIndex: number;
  endIndex: number;
}

export interface VoySearchResult {
  id: string;
  text: string;
  page: number;
  similarity: number;
}

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  relevantChunks?: (PDFChunk & { similarity: number })[];
}

export interface ChatState {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
}
