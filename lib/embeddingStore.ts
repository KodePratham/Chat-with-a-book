import { PDFChunk } from "./types";
import { InferenceClient } from "@huggingface/inference";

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

const EMBEDDING_MODEL = "google/embeddinggemma-300m";

let voyInstance: Voy | null = null;
let hfClient: InferenceClient | null = null;
let currentApiKey: string | null = null;
let chunkMetadata: Map<string, PDFChunk> = new Map();

function getHFClient(apiKey: string): InferenceClient {
  if (!hfClient || currentApiKey !== apiKey) {
    hfClient = new InferenceClient(apiKey);
    currentApiKey = apiKey;
  }
  return hfClient;
}

async function generateEmbedding(text: string, apiKey: string): Promise<number[]> {
  const client = getHFClient(apiKey);
  
  // Use the document prompt format for embeddinggemma
  const formattedText = `title: none | text: ${text}`;
  
  console.log("[Embedding] Calling Hugging Face API with model:", EMBEDDING_MODEL);
  console.log("[Embedding] Input text length:", text.length);
  
  try {
    const result = await client.featureExtraction({
      model: EMBEDDING_MODEL,
      inputs: formattedText,
    });
    
    console.log("[Embedding] API response received, type:", typeof result, "isArray:", Array.isArray(result));
    
    // The result is a nested array, we need to flatten it
    if (Array.isArray(result)) {
      // Handle nested arrays - embeddinggemma returns a 2D array
      if (Array.isArray(result[0])) {
        console.log("[Embedding] Embedding dimension:", (result[0] as number[]).length);
        return result[0] as number[];
      }
      console.log("[Embedding] Embedding dimension:", result.length);
      return result as number[];
    }
    
    throw new Error("Unexpected embedding response format");
  } catch (error) {
    console.error("[Embedding] Error calling Hugging Face API:", error);
    throw error;
  }
}

export async function embedPDFToVoy(
  file: File,
  chunks: Array<{ text: string; startIndex: number; endIndex: number }>,
  apiKey: string,
  onProgress?: (progress: EmbeddingProgress) => void
): Promise<{
  serializedIndex: string;
  chunks: PDFChunk[];
}> {
  console.log("[EmbedPDF] Starting embedding process for:", file.name);
  console.log("[EmbedPDF] Total chunks to embed:", chunks.length);
  
  if (!apiKey || apiKey.trim() === "") {
    throw new Error("Hugging Face API key is required");
  }
  
  console.log("[EmbedPDF] API key provided (length):", apiKey.length);

  // Dynamically import voy-search to avoid SSR issues
  const { Voy } = await import("voy-search");
  console.log("[EmbedPDF] Voy search library loaded");
  
  // Initialize Voy instance
  voyInstance = new Voy();
  chunkMetadata = new Map();

  onProgress?.({
    current: 0,
    total: chunks.length,
    status: "loading-model",
    message: "Connecting to Hugging Face API...",
  });

  const pdfChunks: PDFChunk[] = [];
  const embeddedResources: EmbeddedResource[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];

    onProgress?.({
      current: i + 1,
      total: chunks.length,
      status: "processing",
      message: `Embedding chunk ${i + 1} of ${chunks.length} using EmbeddingGemma...`,
    });

    const embedding = await generateEmbedding(chunk.text, apiKey);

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
    
    console.log(`[EmbedPDF] Embedded chunk ${i + 1}/${chunks.length}`);
  }

  // Add all embeddings to Voy at once using the correct Resource format
  console.log("[EmbedPDF] Indexing all embeddings in Voy...");
  const resource: Resource = { embeddings: embeddedResources };
  voyInstance.index(resource);
  console.log("[EmbedPDF] Voy indexing complete");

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
  apiKey: string,
  topK: number = 5
): Promise<Array<PDFChunk & { similarity: number }>> {
  console.log("[Search] Starting search for query:", query);
  console.log("[Search] Top K:", topK);
  
  if (!voyInstance) {
    throw new Error("Voy index not initialized");
  }

  if (!apiKey || apiKey.trim() === "") {
    throw new Error("Hugging Face API key is required");
  }

  // Use the query prompt format for embeddinggemma
  const formattedQuery = `task: search result | query: ${query}`;
  console.log("[Search] Generating query embedding...");
  const queryEmbedding = await generateEmbedding(formattedQuery, apiKey);
  console.log("[Search] Query embedding generated, dimension:", queryEmbedding.length);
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
