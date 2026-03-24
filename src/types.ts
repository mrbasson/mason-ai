// ── Tool System ──────────────────────────────────────────────

export interface ToolParameter {
    type: string;
    description?: string;
    enum?: string[];
    /** For type:"array" — describes each element */
    items?: ToolParameter;
    /** For type:"object" — nested properties */
    properties?: Record<string, ToolParameter>;
    required?: string[];
}

export interface ToolInputSchema {
    type: "object";
    properties: Record<string, ToolParameter>;
    required?: string[];
}

export interface ToolDefinition {
    /** Tool name (snake_case, matches what the LLM sees) */
    name: string;
    /** Human-readable description for the LLM */
    description: string;
    /** JSON Schema for the tool's input parameters */
    inputSchema: ToolInputSchema;
    /** Execute the tool and return a string result */
    execute: (input: Record<string, unknown>) => Promise<string>;
}

// ── Agent ────────────────────────────────────────────────────

export interface ConversationMessage {
    role: "user" | "model";
    parts: MessagePart[];
}

export type MessagePart =
    | { text: string }
    | { functionCall: { name: string; args: Record<string, unknown> } }
    | { functionResponse: { name: string; response: Record<string, unknown> } };
