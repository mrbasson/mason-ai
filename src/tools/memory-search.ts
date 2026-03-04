import type { ToolDefinition } from "../types.js";
import { searchMemories } from "../memory.js";

export const memorySearchTool: ToolDefinition = {
    name: "search_memory",
    description:
        "Search your persistent memory for previously saved facts, preferences, or notes. Use this when the user asks about something you might have saved before, or when you need to recall past information.",
    inputSchema: {
        type: "object",
        properties: {
            query: {
                type: "string",
                description: "Search query — keywords or phrases to look for in memory.",
            },
            limit: {
                type: "number",
                description: "Maximum number of results to return (default: 5).",
            },
        },
        required: ["query"],
    },

    async execute(input: Record<string, unknown>): Promise<string> {
        const query = input.query as string;
        const limit = (input.limit as number) || 5;

        const results = searchMemories(query, limit);

        if (results.length === 0) {
            return JSON.stringify({
                found: 0,
                message: "No memories found matching that query.",
            });
        }

        return JSON.stringify({
            found: results.length,
            memories: results.map((m) => ({
                id: m.id,
                content: m.content,
                category: m.category,
                saved_at: m.created_at,
            })),
        });
    },
};
