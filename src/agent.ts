import OpenAI from "openai";
import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/index.js";
import { config } from "./config.js";
import { tools, toolMap } from "./tools/index.js";
import { searchMemories, getMemoryCount } from "./memory.js";
import { searchConversations, searchKnowledge, upsertConversation } from "./pinecone.js";
import type { ConversationMessage } from "./types.js";

export const openaiClient = new OpenAI({ apiKey: config.openaiApiKey });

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
    
IMAGE ANALYSIS INSTRUCTIONS:
- When the user sends an image (e.g. a YouTube thumbnail screenshot), you will receive it as part of the message.
- Analyse the image carefully and provide detailed, structured feedback.
- For YouTube thumbnails specifically, evaluate: visual clarity, text legibility, emotional impact, design quality, colour contrast, and niche fit.
- Provide a score out of 100 and actionable improvement suggestions.

POSTING & IMAGE INSTRUCTIONS:
- When a user asks you to "post" something to X/Twitter, you MUST follow a 2-step process for safety:
    1. FIRST, draft the post. If an image is needed, use the generate_image tool. Show the draft text and explain that you've prepared the image.
    2. IMPORTANT: To show the user the generated image on Telegram, your response MUST include the exact tag: [IMAGE_GENERATED:absolute_path_from_tool]. The Telegram bot will use this to display the picture.
    3. Ask the user for approval (e.g., "Does this look good to go ahead?").
    4. DO NOT call the post_tweet tool until the user has given explicit approval (e.g., "Go ahead", "Post it", "Looks good").
    5. When posting, pass the exact text and the imagePath you saved from the draft step.

INVOICE INSTRUCTIONS:
- When the user asks for an invoice, call the generate_invoice tool.
- IMPORTANT: After calling generate_invoice, your response MUST include the exact tag from the tool result: [INVOICE_GENERATED:absolute_path]. The Telegram bot uses this tag to automatically send the PDF file to the user.
- Do NOT describe the file path in plain text — just include the tag and a short friendly confirmation message.`;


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
 * Convert our tool definitions to OpenAI's function declaration format.
 */
function getOpenAIFunctionDeclarations(): ChatCompletionTool[] {
    return tools.map((t) => ({
        type: "function",
        function: {
            name: t.name,
            description: t.description,
            parameters: t.inputSchema as any,
        }
    }));
}

/**
 * Convert our conversation history to OpenAI's Messages format.
 */
function toOpenAIMessages(history: ConversationMessage[]): ChatCompletionMessageParam[] {
    return history.map((msg) => {
        const textPart = msg.parts.find(p => "text" in p) as { text: string } | undefined;
        return {
            role: msg.role === "model" ? "assistant" : "user",
            content: textPart?.text || "",
        };
    });
}

/**
 * Run the agentic tool loop.
 */
export async function runAgentLoop(
    userMessage: string,
    history: ConversationMessage[],
    userId: number,
    imageBase64?: string,
    imageMimeType?: string
): Promise<{ reply: string; updatedHistory: ConversationMessage[] }> {
    // Auto-retrieve relevant memories for context
    const memoryContext = await getMemoryContext(userMessage, userId);
    const systemPrompt = buildSystemPrompt(memoryContext);

    // Build conversation contents for the API call
    // When an image is provided, send it as a multipart vision message
    const userContent: ChatCompletionMessageParam = imageBase64
        ? {
            role: "user",
            content: [
                {
                    type: "image_url",
                    image_url: { url: `data:${imageMimeType ?? "image/jpeg"};base64,${imageBase64}` }
                },
                {
                    type: "text",
                    text: userMessage || "Please analyse this image."
                }
            ] as any
        }
        : { role: "user", content: userMessage };

    const openaiMessages: ChatCompletionMessageParam[] = [
        { role: "system", content: systemPrompt },
        ...toOpenAIMessages(history),
        userContent
    ];

    const toolsConfig = getOpenAIFunctionDeclarations();

    let iterations = 0;

    while (iterations < config.maxIterations) {
        iterations++;

        // Handle case where user still has gemini configured in env or default
        let modelParam = config.model;
        if (modelParam.startsWith("gemini")) {
            modelParam = "gpt-4o-mini";
        }

        const response = await openaiClient.chat.completions.create({
            model: modelParam,
            messages: openaiMessages,
            tools: toolsConfig.length > 0 ? toolsConfig : undefined,
        });

        const choice = response.choices[0].message;

        if (!choice.tool_calls || choice.tool_calls.length === 0) {
            // No function calls — extract final text
            const reply = choice.content ?? "(no response)";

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

        // OpenAI wants to call functions — execute them
        openaiMessages.push(choice);

        for (const rawTc of choice.tool_calls) {
            const tc = rawTc as any;
            const name = tc.function.name;
            const tool = toolMap.get(name);
            let result: string;

            try {
                const args = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
                if (!tool) {
                    result = JSON.stringify({ error: `Unknown tool: ${name}` });
                    console.warn(`⚠️  Unknown tool requested: ${name}`);
                } else {
                    console.log(`🔧 Executing tool: ${tool.name}`);
                    result = await tool.execute(args);
                }
            } catch (err) {
                result = JSON.stringify({
                    error: `Tool execution failed: ${err instanceof Error ? err.message : String(err)}`,
                });
                console.error(`❌ Tool ${name} failed:`, err);
            }

            openaiMessages.push({
                role: "tool",
                tool_call_id: tc.id,
                content: result,
            });
        }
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
