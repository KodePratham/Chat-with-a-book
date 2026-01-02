/**
 * Extract text content from a PDF file
 * Uses pdfjs-dist with worker disabled for browser compatibility
 */
export async function extractTextFromPDF(file: File): Promise<string> {
  // Dynamically import pdfjs-dist to avoid server-side loading issues
  const pdfjsLib = await import("pdfjs-dist");
  
  // Disable worker to avoid loading issues
  (pdfjsLib as any).GlobalWorkerOptions.workerSrc = "";
  
  const arrayBuffer = await file.arrayBuffer();
  
  // Load PDF with worker disabled
  const loadingTask = pdfjsLib.getDocument({
    data: arrayBuffer,
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true,
  });
  
  const pdf = await loadingTask.promise;
  let fullText = "";

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(" ");
    fullText += pageText + "\n";
  }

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

  return chunks;
}
