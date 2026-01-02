import { InferenceClient } from "@huggingface/inference";
import { PDFChunk } from "./types";
import { searchVoy } from "./embeddingStore";

// Using the model you specified - with chatCompletion API (conversational task)
const CHAT_MODEL = "google/gemma-2-2b-it";

interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

let hfChatClient: InferenceClient | null = null;

function getChatClient(apiKey: string): InferenceClient {
  if (!hfChatClient) {
    hfChatClient = new InferenceClient(apiKey);
  }
  return hfChatClient;
}

export async function generateChatResponse(
  query: string,
  apiKey: string,
  conversationHistory: ChatMessage[] = []
): Promise<{ answer: string; relevantChunks: (PDFChunk & { similarity: number })[] }> {
  console.log("[Chat] Generating response for query:", query);
  
  if (!apiKey || apiKey.trim() === "") {
    throw new Error("Hugging Face API key is required");
  }

  // First, retrieve relevant context from the embedded document
  let relevantChunks: (PDFChunk & { similarity: number })[] = [];
  let context = "";
  
  try {
    relevantChunks = await searchVoy(query, apiKey, 3);
    context = relevantChunks
      .map((chunk, idx) => `[Context ${idx + 1}] ${chunk.text}`)
      .join("\n\n");
    console.log("[Chat] Retrieved", relevantChunks.length, "relevant chunks");
  } catch (error) {
    console.warn("[Chat] Could not retrieve context:", error);
  }

  // Build the conversation with context
  const messages: Array<{ role: "user" | "assistant" | "system"; content: string }> = [
    {
      role: "system",
      content: `You are a helpful assistant that answers questions based on the provided document context. Be concise and accurate. If the context doesn't contain relevant information to answer the question, say so honestly.`
    }
  ];

  // Add conversation history (last 4 messages to keep context reasonable)
  const recentHistory = conversationHistory.slice(-4);
  for (const msg of recentHistory) {
    messages.push({ role: msg.role, content: msg.content });
  }

  // Add current query with context
  const userMessage = context
    ? `Context from the document:\n${context}\n\nQuestion: ${query}`
    : query;

  messages.push({
    role: "user",
    content: userMessage
  });

  console.log("[Chat] Calling Hugging Face chatCompletion API with model:", CHAT_MODEL);
  
  const client = getChatClient(apiKey);
  
  try {
    // Use chatCompletion API - this is for "conversational" task
    const response = await client.chatCompletion({
      model: CHAT_MODEL,
      messages: messages,
      max_tokens: 500,
      temperature: 0.7,
    });

    const answer = response.choices[0]?.message?.content || "I'm sorry, I couldn't generate a response.";
    
    console.log("[Chat] Response generated successfully");
    
    return {
      answer: answer.trim(),
      relevantChunks
    };
  } catch (error) {
    console.error("[Chat] Error calling Hugging Face API:", error);
    throw new Error(`Failed to generate chat response: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}

export async function streamChatResponse(
  query: string,
  apiKey: string,
  conversationHistory: ChatMessage[] = [],
  onChunk: (chunk: string) => void
): Promise<{ relevantChunks: (PDFChunk & { similarity: number })[] }> {
  console.log("[Chat Stream] Generating streaming response for query:", query);
  
  if (!apiKey || apiKey.trim() === "") {
    throw new Error("Hugging Face API key is required");
  }

  // Retrieve relevant context
  let relevantChunks: (PDFChunk & { similarity: number })[] = [];
  let context = "";
  
  try {
    relevantChunks = await searchVoy(query, apiKey, 3);
    context = relevantChunks
      .map((chunk, idx) => `[Context ${idx + 1}] ${chunk.text}`)
      .join("\n\n");
    console.log("[Chat Stream] Retrieved", relevantChunks.length, "relevant chunks");
  } catch (error) {
    console.warn("[Chat Stream] Could not retrieve context:", error);
  }

  // Build messages
  const messages: Array<{ role: "user" | "assistant" | "system"; content: string }> = [
    {
      role: "system",
      content: `You are a helpful assistant that answers questions based on the provided document context. Be concise and accurate. If the context doesn't contain relevant information to answer the question, say so honestly.`
    }
  ];

  const recentHistory = conversationHistory.slice(-4);
  for (const msg of recentHistory) {
    messages.push({ role: msg.role, content: msg.content });
  }

  const userMessage = context
    ? `Context from the document:\n${context}\n\nQuestion: ${query}`
    : query;

  messages.push({
    role: "user",
    content: userMessage
  });

  console.log("[Chat Stream] Calling Hugging Face chatCompletionStream API with model:", CHAT_MODEL);
  
  const client = getChatClient(apiKey);
  
  try {
    // Use chatCompletionStream API - this is for "conversational" task with streaming
    const stream = client.chatCompletionStream({
      model: CHAT_MODEL,
      messages: messages,
      max_tokens: 500,
      temperature: 0.7,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || "";
      if (content) {
        onChunk(content);
      }
    }
    
    console.log("[Chat Stream] Streaming complete");
    
    return { relevantChunks };
  } catch (error) {
    console.error("[Chat Stream] Error calling Hugging Face API:", error);
    throw new Error(`Failed to generate chat response: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}
