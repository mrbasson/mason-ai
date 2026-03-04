import OpenAI from "openai";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { writeFile, rm } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { config } from "./src/config.js";

const openai = new OpenAI({
    apiKey: config.openaiApiKey,
});

async function main() {
    console.log("Starting test...");
    // 1. Get a test audio file
    // We can use a public sample audio file for testing the OpenAI fetch
    const fileUrl = "https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg";
    console.log("Downloading audio from:", fileUrl);

    const tempFilePath = join(tmpdir(), `voice_test_${randomUUID()}.wav`);

    try {
        const response = await fetch(fileUrl);
        if (!response.ok) {
            throw new Error(`Failed to fetch audio: ${response.statusText}`);
        }

        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        console.log("Saving temp file to:", tempFilePath);
        await writeFile(tempFilePath, buffer);

        console.log("Sending to OpenAI Whisper...");
        const transcription = await openai.audio.transcriptions.create({
            file: createReadStream(tempFilePath),
            model: "whisper-1",
            response_format: "text",
        });

        console.log("Success! Transcription:");
        console.log(transcription);
    } catch (error) {
        console.error("Test failed with error:");
        console.error(error);
    } finally {
        try {
            await rm(tempFilePath, { force: true });
        } catch (err) {
            console.error("Failed to clean up temp voice file:", err);
        }
    }
}

main();
