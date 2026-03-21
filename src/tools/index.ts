import type { ToolDefinition } from "../types.js";
import { getCurrentTimeTool } from "./get-current-time.js";
import { memorySaveTool } from "./memory-save.js";
import { memorySearchTool } from "./memory-search.js";
import { memoryListTool } from "./memory-list.js";
import { ingestKnowledgeTool } from "./knowledge-ingest.js";
import { sendEmailTool, checkEmailTool, readEmailTool } from "./email.js";
import { postTweetTool } from "./x.js";
import { imageGenerationTool } from "./nanobanana.js";
import { generateInvoiceTool } from "./invoice.js";

/** All registered tools */
export const tools: ToolDefinition[] = [
    getCurrentTimeTool,
    memorySaveTool,
    memorySearchTool,
    memoryListTool,
    ingestKnowledgeTool,
    sendEmailTool,
    checkEmailTool,
    readEmailTool,
    postTweetTool,
    imageGenerationTool,
    generateInvoiceTool,
];

/** Lookup a tool by name */
export const toolMap = new Map<string, ToolDefinition>(
    tools.map((t) => [t.name, t])
);

/** Add dynamically loaded tools (like MCP tools) */
export function addTools(newTools: ToolDefinition[]) {
    tools.push(...newTools);
    for (const t of newTools) {
        toolMap.set(t.name, t);
    }
}

