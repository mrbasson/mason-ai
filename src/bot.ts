import { Bot } from "grammy";
import { config } from "./config.js";
import { runAgentLoop } from "./agent.js";
import {
    saveConversationTurn,
    getConversationHistory,
    clearConversationHistory,
} from "./memory.js";
import type { ConversationMessage } from "./types.js";
import { transcribeAudio } from "./voice.js";

// ── Bot setup ────────────────────────────────────────────────

export const bot = new Bot(config.telegramBotToken);

// Security middleware: silently ignore unauthorized users
bot.use(async (ctx, next) => {
    const userId = ctx.from?.id;
    if (!userId || !config.allowedUserIds.includes(userId)) {
        return;
    }
    await next();
});

// /start command
bot.command("start", async (ctx) => {
    await ctx.reply(
        "👋 Hey! I'm **Mason**, your personal AI assistant.\n\n" +
        "Just send me a message and I'll do my best to help.\n" +
        "I have persistent memory — I'll remember things you tell me across conversations!\n\n" +
        "Commands:\n" +
        "• /clear — clear conversation history (memories are kept)\n" +
        "• /memories — see what I remember",
        { parse_mode: "Markdown" }
    );
});

// /clear command — reset conversation history (not memories!)
bot.command("clear", async (ctx) => {
    const userId = ctx.from!.id;
    clearConversationHistory(userId);
    await ctx.reply(
        "🧹 Conversation history cleared.\n💾 Your saved memories are still intact."
    );
});

// /memories command — show what the bot remembers
bot.command("memories", async (ctx) => {
    // Trigger the agent to use the list_memories tool
    const userId = ctx.from!.id;
    const history = loadHistory(userId);

    await ctx.replyWithChatAction("typing");

    try {
        const { reply, updatedHistory } = await runAgentLoop(
            "List everything you remember about me. Use the list_memories tool.",
            history,
            userId
        );

        saveHistory(userId, updatedHistory);
        await ctx.reply(reply);
    } catch (err) {
        console.error("❌ Agent error:", err);
        await ctx.reply("Sorry, something went wrong retrieving memories.");
    }
});

// Handle photo messages (e.g. YouTube thumbnail screenshots)
bot.on("message:photo", async (ctx) => {
    const userId = ctx.from.id;
    const caption = ctx.message.caption ?? "";

    await ctx.replyWithChatAction("typing");

    try {
        // Telegram provides photos in multiple sizes — take the largest (last in array)
        const photos = ctx.message.photo;
        const bestPhoto = photos[photos.length - 1];

        // Get the download URL for this file
        const file = await ctx.api.getFile(bestPhoto.file_id);
        const fileUrl = `https://api.telegram.org/file/bot${config.telegramBotToken}/${file.file_path}`;

        // Download the image bytes and encode as base64
        const response = await fetch(fileUrl);
        if (!response.ok) {
            throw new Error(`Failed to download photo: ${response.statusText}`);
        }
        const buffer = Buffer.from(await response.arrayBuffer());
        const imageBase64 = buffer.toString("base64");

        // Determine MIME type from file extension (Telegram photos are always JPEG)
        const filePath = file.file_path ?? "";
        const imageMimeType = filePath.endsWith(".png") ? "image/png" : "image/jpeg";

        // Use caption as the user message (or a default prompt)
        const userMessage = caption.trim() || "Please analyse this image.";

        console.log(`📸 Photo received from user ${userId} (${bestPhoto.width}x${bestPhoto.height}), caption: "${userMessage}"`);

        const history = loadHistory(userId);
        const { reply, updatedHistory } = await runAgentLoop(
            userMessage,
            history,
            userId,
            imageBase64,
            imageMimeType
        );

        saveHistory(userId, updatedHistory);
        saveConversationTurn(userId, "user", `[Photo] ${userMessage}`);
        saveConversationTurn(userId, "model", reply);

        await ctx.reply(reply);
    } catch (err: any) {
        console.error("❌ Photo processing error:", err);
        await ctx.reply(`Sorry, I had trouble processing that image. Error: ${err?.message || String(err)}`);
    }
});

// Handle voice and audio messages
bot.on(["message:voice", "message:audio"], async (ctx) => {
    const userId = ctx.from.id;

    await ctx.replyWithChatAction("typing");
    const processingMsg = await ctx.reply("🎧 Transcribing your audio...");

    try {
        const file = await ctx.getFile();
        const fileUrl = `https://api.telegram.org/file/bot${config.telegramBotToken}/${file.file_path}`;

        console.log("Downloading audio from:", fileUrl.replace(config.telegramBotToken, "<HIDDEN>"));
        const text = await transcribeAudio(fileUrl);

        // Delete the "transcribing..." message
        await ctx.api.deleteMessage(ctx.chat.id, processingMsg.message_id).catch(() => { });

        if (!text || !text.trim()) {
            await ctx.reply("Sorry, I couldn't hear any speech in that audio.");
            return;
        }

        // Send a confirmation of the transcribed text so user knows what bot heard
        await ctx.reply(`_Transcribed:_ "${text}"`, { parse_mode: "Markdown" });

        // Proceed identically to text messages
        await ctx.replyWithChatAction("typing");
        const history = loadHistory(userId);
        const { reply, updatedHistory } = await runAgentLoop(text, history, userId);

        saveHistory(userId, updatedHistory);
        saveConversationTurn(userId, "user", `[Voice Message] ${text}`);
        saveConversationTurn(userId, "model", reply);

        // Check for generated image tags
        const imageMatch = reply.match(/\[IMAGE_GENERATED:(.+?)\]/);
        const invoiceMatch = reply.match(/\[INVOICE_GENERATED:(.+?)\]/);
        if (invoiceMatch) {
            const pdfPath = invoiceMatch[1];
            const cleanReply = reply.replace(/\[INVOICE_GENERATED:.+?\]/, "").trim();
            const { InputFile } = await import("grammy");
            await ctx.replyWithDocument(new InputFile(pdfPath), {
                caption: cleanReply || "Here is your invoice! 🧾"
            });
        } else if (imageMatch) {
            const imagePath = imageMatch[1];
            const cleanReply = reply.replace(/\[IMAGE_GENERATED:.+?\]/, "").trim();
            const { InputFile } = await import("grammy");
            await ctx.replyWithPhoto(new InputFile(imagePath), {
                caption: cleanReply || "Here is your generated image!"
            });
        } else {
            await ctx.reply(reply);
        }
    } catch (err: any) {
        console.error("❌ Voice processing error:");
        console.error(err);
        await ctx.api.deleteMessage(ctx.chat.id, processingMsg.message_id).catch(() => { });
        await ctx.reply(`Sorry, I had trouble processing that audio message. Error: ${err?.message || String(err)}`);
    }
});

// Handle all text messages
bot.on("message:text", async (ctx) => {
    const userId = ctx.from.id;
    const userMessage = ctx.message.text;

    await ctx.replyWithChatAction("typing");

    try {
        const history = loadHistory(userId);
        const { reply, updatedHistory } = await runAgentLoop(userMessage, history, userId);

        saveHistory(userId, updatedHistory);

        // Persist to database
        saveConversationTurn(userId, "user", userMessage);
        saveConversationTurn(userId, "model", reply);

        // Check for generated image tags
        const imageMatch = reply.match(/\[IMAGE_GENERATED:(.+?)\]/);
        const invoiceMatch = reply.match(/\[INVOICE_GENERATED:(.+?)\]/);
        if (invoiceMatch) {
            const pdfPath = invoiceMatch[1];
            const cleanReply = reply.replace(/\[INVOICE_GENERATED:.+?\]/, "").trim();
            const { InputFile } = await import("grammy");
            await ctx.replyWithDocument(new InputFile(pdfPath), {
                caption: cleanReply || "Here is your invoice! 🧾"
            });
        } else if (imageMatch) {
            const imagePath = imageMatch[1];
            const cleanReply = reply.replace(/\[IMAGE_GENERATED:.+?\]/, "").trim();
            const { InputFile } = await import("grammy");
            await ctx.replyWithPhoto(new InputFile(imagePath), {
                caption: cleanReply || "Here is your generated image!"
            });
        } else {
            await ctx.reply(reply);
        }
    } catch (err: any) {
        console.error("❌ Agent error:", err);
        const errorMessage = err instanceof Error ? err.message : String(err);
        await ctx.reply(`❌ Agent Error:\n\n${errorMessage}`);
    }
});

// Error handler
bot.catch((err) => {
    console.error("❌ Bot error:", err.message);
});

// ── Helpers ──────────────────────────────────────────────────

/**
 * Load conversation history from DB and convert to ConversationMessage format.
 * We use the DB for persistence but still pass messages as the Gemini-compatible format.
 */
function loadHistory(userId: number): ConversationMessage[] {
    const rows = getConversationHistory(userId, 20);
    return rows.map((row) => ({
        role: row.role as "user" | "model",
        parts: [{ text: row.content }],
    }));
}

/**
 * We don't need to re-save the full history since we persist individual turns above.
 * This is a no-op placeholder for future in-memory caching if needed.
 */
function saveHistory(_userId: number, _history: ConversationMessage[]): void {
    // Conversation turns are saved individually in the message handler
}
