import { Pinecone } from "@pinecone-database/pinecone";
import { GoogleGenAI } from "@google/genai";
import { config } from "./config.js";

// Initialize Gemini for embeddings
const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

// Initialize Pinecone
const pc = new Pinecone({
    apiKey: config.pineconeApiKey,
});

const index = pc.Index(config.pineconeIndex);

/**
 * Get embedding vector for a given text using Gemini's text-embedding-004 model.
 */
export async function getEmbedding(text: string): Promise<number[]> {
    try {
        const response = await ai.models.embedContent({
            model: "gemini-embedding-001",
            contents: text,
        });

        // The response contains the embeddings array. We extract the values.
        const values = response.embeddings?.[0]?.values;
        if (!values) {
            throw new Error("No embedding values returned from Gemini.");
        }
        return values;
    } catch (error) {
        console.error("❌ Error generating embedding:", error);
        throw error;
    }
}

/**
 * Helper to chunk text with a specific size and overlap.
 */
export function chunkText(text: string, chunkSize: number = 1000, overlap: number = 150): string[] {
    const chunks: string[] = [];
    let i = 0;
    while (i < text.length) {
        chunks.push(text.slice(i, i + chunkSize));
        i += chunkSize - overlap;
    }
    return chunks;
}

/**
 * Generic upsert to a Pinecone namespace.
 */
async function upsertToNamespace(
    namespace: string,
    id: string,
    text: string,
    metadata?: Record<string, any>
): Promise<void> {
    const vector = await getEmbedding(text);
    await index.namespace(namespace).upsert({
        records: [
            {
                id,
                values: vector,
                metadata: {
                    text,
                    ...metadata,
                    created_at: new Date().toISOString()
                },
            },
        ]
    });
}

/**
 * Generic search in a Pinecone namespace.
 */
async function searchNamespace(
    namespace: string,
    query: string,
    limit: number = 5
) {
    const vector = await getEmbedding(query);
    const results = await index.namespace(namespace).query({
        vector,
        topK: limit,
        includeMetadata: true,
    });

    return results.matches.map(match => ({
        id: match.id,
        score: match.score,
        metadata: match.metadata as { text: string;[key: string]: any },
    }));
}

// ── Specialized Functions ─────────────────────────────────────────

/**
 * Sweeps user + assistant exchanges into the `conversations` namespace.
 */
export async function upsertConversation(
    userId: number,
    role: string,
    content: string
): Promise<void> {
    const id = `conv_${userId}_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    await upsertToNamespace("conversations", id, content, { role, userId });
}

export async function searchConversations(
    query: string,
    userId: number,
    limit: number = 5
) {
    // Note: We might want to filter by userId if we have multiple users
    // Pinecone allows metadata filtering, but we keep it simple for now or you can add filter: { userId }
    const vector = await getEmbedding(query);
    const results = await index.namespace("conversations").query({
        vector,
        topK: limit,
        includeMetadata: true,
        filter: { userId }
    });

    return results.matches.map(match => ({
        id: match.id,
        score: match.score,
        metadata: match.metadata as { text: string; role: string; userId: number; created_at: string },
    }));
}

/**
 * Ingests knowledge (e.g., long text) into chunks and stores in `knowledge` namespace.
 */
export async function upsertKnowledge(
    sourceName: string,
    fullText: string
): Promise<void> {
    const chunks = chunkText(fullText, 1000, 150);

    // Process sequentially or in batches to avoid rate limits
    for (let i = 0; i < chunks.length; i++) {
        const id = `know_${sourceName}_${i}_${Date.now()}`;
        await upsertToNamespace("knowledge", id, chunks[i], {
            source: sourceName,
            chunkIndex: i,
            totalChunks: chunks.length
        });
    }
}

export async function searchKnowledge(
    query: string,
    limit: number = 3
) {
    return await searchNamespace("knowledge", query, limit);
}
