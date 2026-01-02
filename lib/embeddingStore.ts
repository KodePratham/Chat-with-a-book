import { PDFChunk } from "./types";

export interface EmbeddingProgress {
  current: number;
  total: number;
  status: "loading-model" | "processing" | "complete";
  message: string;
}

// Types imported dynamically
type Voy = import("voy-search").Voy;
type Resource = import("voy-search").Resource;
type EmbeddedResource = import("voy-search").EmbeddedResource;
type SearchResult = import("voy-search").SearchResult;
type FeatureExtractionPipeline = import("@xenova/transformers").FeatureExtractionPipeline;

let voyInstance: Voy | null = null;
let extractor: FeatureExtractionPipeline | null = null;
let chunkMetadata: Map<string, PDFChunk> = new Map();

async function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractor) {
    // Dynamically import transformers.js to avoid SSR issues
    const { pipeline } = await import("@xenova/transformers");
    extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
  }
  return extractor;
}

async function generateEmbedding(text: string): Promise<number[]> {
  const ext = await getExtractor();
  const output = await ext(text, { pooling: "mean", normalize: true });
  return Array.from(output.data as Float32Array);
}

export async function embedPDFToVoy(
  file: File,
  chunks: Array<{ text: string; startIndex: number; endIndex: number }>,
  onProgress?: (progress: EmbeddingProgress) => void
): Promise<{
  serializedIndex: string;
  chunks: PDFChunk[];
}> {
  // Dynamically import voy-search to avoid SSR issues
  const { Voy } = await import("voy-search");
  
  // Initialize Voy instance
  voyInstance = new Voy();
  chunkMetadata = new Map();

  onProgress?.({
    current: 0,
    total: chunks.length,
    status: "loading-model",
    message: "Loading embedding model...",
  });

  const pdfChunks: PDFChunk[] = [];
  const embeddedResources: EmbeddedResource[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];

    onProgress?.({
      current: i + 1,
      total: chunks.length,
      status: "processing",
      message: `Embedding chunk ${i + 1} of ${chunks.length}...`,
    });

    const embedding = await generateEmbedding(chunk.text);

    const pdfChunk: PDFChunk = {
      id: `chunk-${i}`,
      text: chunk.text,
      page: Math.floor(i / 10) + 1, // Rough estimate
      startIndex: chunk.startIndex,
      endIndex: chunk.endIndex,
    };

    // Build the embedded resource for Voy
    const embeddedResource: EmbeddedResource = {
      id: pdfChunk.id,
      title: `Chunk ${i + 1}`,
      url: `#chunk-${i}`,
      embeddings: embedding,
    };

    embeddedResources.push(embeddedResource);
    chunkMetadata.set(pdfChunk.id, pdfChunk);
    pdfChunks.push(pdfChunk);
  }

  // Add all embeddings to Voy at once using the correct Resource format
  const resource: Resource = { embeddings: embeddedResources };
  voyInstance.index(resource);

  onProgress?.({
    current: chunks.length,
    total: chunks.length,
    status: "complete",
    message: "Embedding complete!",
  });

  return {
    serializedIndex: voyInstance.serialize(),
    chunks: pdfChunks,
  };
}

export async function searchVoy(
  query: string,
  topK: number = 5
): Promise<Array<PDFChunk & { similarity: number }>> {
  if (!voyInstance) {
    throw new Error("Voy index not initialized");
  }

  const queryEmbedding = await generateEmbedding(query);
  // Voy expects Float32Array for the query
  const queryFloat32 = new Float32Array(queryEmbedding);
  const searchResult: SearchResult = voyInstance.search(queryFloat32, topK);

  return searchResult.neighbors.map((neighbor) => {
    const metadata = chunkMetadata.get(neighbor.id);
    if (!metadata) {
      throw new Error(`Metadata not found for chunk ${neighbor.id}`);
    }
    return {
      ...metadata,
      similarity: 1.0, // Voy doesn't return similarity scores directly
    };
  });
}
