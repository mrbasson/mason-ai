import { GoogleGenAI, Type } from "@google/genai";
import type { Content, FunctionCall, FunctionDeclaration } from "@google/genai";
import { config } from "./config.js";
import { tools, toolMap } from "./tools/index.js";
import { searchMemories, getMemoryCount } from "./memory.js";
import { searchConversations, searchKnowledge, upsertConversation } from "./pinecone.js";
import type { ConversationMessage } from "./types.js";

export const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

/**
 * Build the system prompt with memory context injected.
 */
function buildSystemPrompt(memoryContext: string): string {
    const base = `You are Mason, a personal AI assistant running on Telegram.
You are helpful, concise, and friendly. You must always address the user as "Mr Basson".
You have access to tools — use them when they would help answer the user's question.
Keep responses short and conversational unless the user asks for detail.
When you use a tool, interpret the result naturally — don't just dump raw JSON.

MEMORY INSTRUCTIONS:
- You have persistent memory that survives across conversations and restarts.
- When the user tells you personal information (name, preferences, facts, important dates), save it using the save_memory tool.
- When the user asks about something you might have saved before, use search_memory to check.
- Be proactive about remembering things — if someone says "I love pizza", save that as a preference.
- When recalling memories, speak naturally — don't say "according to my database" or "I found in memory". Just recall it like a human would.
    
POSTING & IMAGE INSTRUCTIONS:
- When a user asks you to "post" something to X/Twitter, you MUST follow a 2-step process for safety:
    1. FIRST, draft the post. If an image is needed, use the generate_image tool. Show the draft text and explain that you've prepared the image.
    2. IMPORTANT: To show the user the generated image on Telegram, your response MUST include the exact tag: [IMAGE_GENERATED:absolute_path_from_tool]. The Telegram bot will use this to display the picture.
    3. Ask the user for approval (e.g., "Does this look good to go ahead?").
    4. DO NOT call the post_tweet tool until the user has given explicit approval (e.g., "Go ahead", "Post it", "Looks good").
    5. When posting, pass the exact text and the imagePath you saved from the draft step.`;

    if (memoryContext) {
        return `${base}\n\nRELEVANT CONTEXT (auto-retrieved):\n${memoryContext}`;
    }

    return base;
}

/**
 * Auto-retrieve relevant memories based on the user's message.
 */
async function getMemoryContext(userMessage: string, userId: number): Promise<string> {
    let context = "";

    // 1. Core Facts (from DB)
    const count = getMemoryCount();
    if (count > 0) {
        const results = searchMemories(userMessage, 5);
        if (results.length > 0) {
            context += "CORE MEMORIES (Facts/Preferences):\n";
            context += results
                .map((m) => `- [${m.category}] ${m.content} (saved: ${m.created_at})`)
                .join("\n") + "\n\n";
        }
    }

    // 2. Semantic Conversation History (from Pinecone)
    try {
        const convResults = await searchConversations(userMessage, userId, 3);
        if (convResults.length > 0) {
            context += "PAST CONVERSATIONS (Related Semantic Context):\n";
            context += convResults
                .map((m) => `- ${m.metadata.role}: ${m.metadata.text} (date: ${m.metadata.created_at})`)
                .join("\n") + "\n\n";
        }
    } catch (e) {
        console.warn("⚠️ Pinecone searchConversations failed:", e);
    }

    // 3. Knowledge Base (from Pinecone)
    try {
        const knowResults = await searchKnowledge(userMessage, 2);
        if (knowResults.length > 0) {
            context += "KNOWLEDGE BASE (Ingested Documents):\n";
            context += knowResults
                .map((m) => `- [${m.metadata.source}] ${m.metadata.text}`)
                .join("\n") + "\n\n";
        }
    } catch (e) {
        console.warn("⚠️ Pinecone searchKnowledge failed:", e);
    }

    return context.trim();
}

/**
 * Convert our tool definitions to Gemini's function declaration format.
 */
function getGeminiFunctionDeclarations(): FunctionDeclaration[] {
    return tools.map((t) => ({
        name: t.name,
        description: t.description,
        parameters: {
            type: Type.OBJECT,
            properties: Object.fromEntries(
                Object.entries(t.inputSchema.properties).map(([key, prop]) => [
                    key,
                    {
                        type: prop.type.toUpperCase() as Type,
                        description: prop.description,
                        ...(prop.enum ? { enum: prop.enum } : {}),
                    },
                ])
            ),
            required: t.inputSchema.required ?? [],
        },
    }));
}

/**
 * Convert our conversation history to Gemini's Content format.
 */
function toGeminiContents(history: ConversationMessage[]): Content[] {
    return history.map((msg) => ({
        role: msg.role,
        parts: msg.parts,
    }));
}

/**
 * Run the agentic tool loop.
 *
 * Sends the user's message to Gemini with function declarations.
 * If Gemini returns functionCall parts, executes them and feeds results back.
 * Loops until Gemini returns a text response or we hit maxIterations.
 */
export async function runAgentLoop(
    userMessage: string,
    history: ConversationMessage[],
    userId: number
): Promise<{ reply: string; updatedHistory: ConversationMessage[] }> {
    // Auto-retrieve relevant memories for context
    const memoryContext = await getMemoryContext(userMessage, userId);
    const systemPrompt = buildSystemPrompt(memoryContext);

    // Build conversation contents for the API call
    const contents: Content[] = [
        ...toGeminiContents(history),
        { role: "user", parts: [{ text: userMessage }] },
    ];

    const functionDeclarations = getGeminiFunctionDeclarations();

    let iterations = 0;

    while (iterations < config.maxIterations) {
        iterations++;

        const response = await ai.models.generateContent({
            model: config.model,
            contents,
            config: {
                systemInstruction: systemPrompt,
                tools: [{ functionDeclarations }],
            },
        });

        // Check if Gemini wants to call functions
        const functionCalls: FunctionCall[] = response.functionCalls ?? [];

        if (functionCalls.length === 0) {
            // No function calls — extract final text
            const reply = response.text ?? "(no response)";

            // Update history
            const updatedHistory: ConversationMessage[] = [
                ...history,
                { role: "user", parts: [{ text: userMessage }] },
                { role: "model", parts: [{ text: reply }] },
            ];

            // Asynchronously store to Pinecone (fire-and-forget for performance)
            upsertConversation(userId, "user", userMessage).catch(err =>
                console.error("❌ Failed to upsert user message to Pinecone:", err)
            );
            upsertConversation(userId, "model", reply).catch(err =>
                console.error("❌ Failed to upsert model reply to Pinecone:", err)
            );

            return { reply, updatedHistory };
        }

        // Gemini wants to call functions — execute them
        if (response.candidates?.[0]?.content) {
            contents.push(response.candidates[0].content);
        }

        // Execute each function and build functionResponse parts
        const functionResponseParts: Array<{
            functionResponse: { name: string; response: Record<string, unknown> };
        }> = [];

        for (const fc of functionCalls) {
            const name = fc.name ?? "";
            const tool = toolMap.get(name);
            let result: string;

            if (!tool) {
                result = JSON.stringify({ error: `Unknown tool: ${name}` });
                console.warn(`⚠️  Unknown tool requested: ${name}`);
            } else {
                try {
                    console.log(`🔧 Executing tool: ${tool.name}`);
                    result = await tool.execute(
                        (fc.args as Record<string, unknown>) ?? {}
                    );
                } catch (err) {
                    result = JSON.stringify({
                        error: `Tool execution failed: ${err instanceof Error ? err.message : String(err)}`,
                    });
                    console.error(`❌ Tool ${tool.name} failed:`, err);
                }
            }

            functionResponseParts.push({
                functionResponse: {
                    name,
                    response: JSON.parse(result),
                    id: fc.id // Required in newer Gemini versions to map responses back to requests
                } as any,
            });
        }

        // Feed function results back to Gemini
        contents.push({ role: "user", parts: functionResponseParts });
    }

    // Safety limit reached
    console.warn(
        `⚠️  Agent loop hit max iterations (${config.maxIterations})`
    );

    const updatedHistory: ConversationMessage[] = [
        ...history,
        { role: "user", parts: [{ text: userMessage }] },
        {
            role: "model",
            parts: [
                {
                    text: "I got a bit carried away with tools there. Could you rephrase your question?",
                },
            ],
        },
    ];

    return {
        reply:
            "I got a bit carried away with tools there. Could you rephrase your question?",
        updatedHistory,
    };
}
