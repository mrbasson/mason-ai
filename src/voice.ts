import OpenAI from "openai";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { writeFile, rm } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { config } from "./config.js";

const openai = new OpenAI({
    apiKey: config.openaiApiKey,
});

/**
 * Downloads an audio file from Telegram and transcribes it using OpenAI's Whisper model.
 */
export async function transcribeAudio(fileUrl: string): Promise<string> {
    const tempFilePath = join(tmpdir(), `voice_${randomUUID()}.ogg`);

    try {
        // 1. Download the file
        const response = await fetch(fileUrl);
        if (!response.ok) {
            throw new Error(`Failed to fetch audio: ${response.statusText}`);
        }

        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        // 2. Save temporarily to disk for OpenAI client
        await writeFile(tempFilePath, buffer);

        // 3. Transcribe via Whisper
        // Cast to 'any' initially because openai types might differ in this response format
        const transcription = await openai.audio.transcriptions.create({
            file: createReadStream(tempFilePath),
            model: "whisper-1",
            response_format: "text",
        });

        return transcription as unknown as string;
    } finally {
        // 4. Clean up temporary file
        try {
            await rm(tempFilePath, { force: true });
        } catch (err) {
            console.error("Failed to clean up temp voice file:", err);
        }
    }
}
