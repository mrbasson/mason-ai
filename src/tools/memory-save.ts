import type { ToolDefinition } from "../types.js";
import { saveMemory } from "../memory.js";

export const memorySaveTool: ToolDefinition = {
    name: "save_memory",
    description:
        "Save a fact, preference, or note to persistent memory. Use this when the user tells you something worth remembering for future conversations — their name, preferences, important dates, project details, etc.",
    inputSchema: {
        type: "object",
        properties: {
            content: {
                type: "string",
                description: "The fact or information to remember.",
            },
            category: {
                type: "string",
                description:
                    "Category for organization. One of: general, preference, fact, note, person.",
                enum: ["general", "preference", "fact", "note", "person"],
            },
        },
        required: ["content"],
    },

    async execute(input: Record<string, unknown>): Promise<string> {
        const content = input.content as string;
        const category = (input.category as string) || "general";

        const memory = saveMemory(content, category);

        return JSON.stringify({
            saved: true,
            id: memory.id,
            content: memory.content,
            category: memory.category,
        });
    },
};
