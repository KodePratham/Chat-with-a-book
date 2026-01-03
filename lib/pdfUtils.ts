/**
 * Extract text content from a PDF file
 * Uses pdfjs-dist with worker for better performance
 */
export async function extractTextFromPDF(file: File): Promise<string> {
  console.log("[PDF] Starting PDF extraction for:", file.name);
  
  // Dynamically import pdfjs-dist to avoid server-side loading issues
  const pdfjsLib = await import("pdfjs-dist");
  
  // Set worker source to the local worker file
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  console.log("[PDF] Worker source set to:", pdfjsLib.GlobalWorkerOptions.workerSrc);
  
  const arrayBuffer = await file.arrayBuffer();
  console.log("[PDF] File loaded into memory, size:", arrayBuffer.byteLength, "bytes");
  
  // Load PDF
  const loadingTask = pdfjsLib.getDocument({
    data: arrayBuffer,
  });
  
  const pdf = await loadingTask.promise;
  console.log("[PDF] PDF loaded, pages:", pdf.numPages);
  
  let fullText = "";

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(" ");
    fullText += pageText + "\n";
    console.log(`[PDF] Extracted page ${i}/${pdf.numPages}, chars: ${pageText.length}`);
  }

  console.log("[PDF] Total extracted text length:", fullText.length);
  return fullText;
}

/**
 * Split text into chunks for embedding
 */
export function splitTextIntoChunks(
  text: string,
  chunkSize: number = 500,
  overlap: number = 50
): Array<{ text: string; startIndex: number; endIndex: number }> {
  console.log("[Chunking] Starting text chunking, text length:", text.length);
  console.log("[Chunking] Chunk size:", chunkSize, "Overlap:", overlap);
  
  const chunks = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    chunks.push({
      text: text.substring(start, end),
      startIndex: start,
      endIndex: end,
    });
    start += chunkSize - overlap;
  }

  console.log("[Chunking] Created", chunks.length, "chunks");
  return chunks;
}
