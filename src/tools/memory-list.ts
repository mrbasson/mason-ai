import type { ToolDefinition } from "../types.js";
import { listRecentMemories } from "../memory.js";

export const memoryListTool: ToolDefinition = {
    name: "list_memories",
    description:
        "List the most recent saved memories, optionally filtered by category. Use this when the user asks what you remember or wants to see all saved information.",
    inputSchema: {
        type: "object",
        properties: {
            limit: {
                type: "number",
                description: "Maximum number of memories to return (default: 10).",
            },
            category: {
                type: "string",
                description:
                    "Filter by category. One of: general, preference, fact, note, person.",
                enum: ["general", "preference", "fact", "note", "person"],
            },
        },
        required: [],
    },

    async execute(input: Record<string, unknown>): Promise<string> {
        const limit = (input.limit as number) || 10;
        const category = input.category as string | undefined;

        const memories = listRecentMemories(limit, category);

        if (memories.length === 0) {
            return JSON.stringify({
                count: 0,
                message: category
                    ? `No memories found in category "${category}".`
                    : "No memories saved yet.",
            });
        }

        return JSON.stringify({
            count: memories.length,
            memories: memories.map((m) => ({
                id: m.id,
                content: m.content,
                category: m.category,
                saved_at: m.created_at,
            })),
        });
    },
};
