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
