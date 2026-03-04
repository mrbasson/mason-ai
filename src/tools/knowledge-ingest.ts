import type { ToolDefinition } from "../types.js";
import { upsertKnowledge } from "../pinecone.js";

export const ingestKnowledgeTool: ToolDefinition = {
    name: "ingest_knowledge",
    description:
        "Ingests long texts (like articles, documentation, or transcripts) into the semantic knowledge base for long-term recall. Use this when the user asks you to read, remember, or store a large amount of information.",
    inputSchema: {
        type: "object",
        properties: {
            sourceName: {
                type: "string",
                description: "A descriptive name for the source of this knowledge (e.g., 'Article about TypeScript', 'Meeting Notes', 'User Resume').",
            },
            content: {
                type: "string",
                description: "The full text content to be ingested and chunked.",
            },
        },
        required: ["sourceName", "content"],
    },
    async execute(args: Record<string, unknown>): Promise<string> {
        const { sourceName, content } = args as {
            sourceName: string;
            content: string;
        };

        if (!sourceName || !content) {
            return JSON.stringify({
                status: "error",
                message: "Missing either sourceName or content.",
            });
        }

        try {
            await upsertKnowledge(sourceName, content);
            return JSON.stringify({
                status: "success",
                message: `Successfully ingested knowledge from '${sourceName}'.`,
            });
        } catch (error) {
            console.error("❌ Failed to ingest knowledge:", error);
            return JSON.stringify({
                status: "error",
                message: error instanceof Error ? error.message : String(error),
            });
        }
    },
};
