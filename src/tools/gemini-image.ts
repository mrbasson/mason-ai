import { GoogleGenAI } from "@google/genai";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { config } from "../config.js";
import type { ToolDefinition } from "../types.js";

/**
 * Gemini Imagen 3 Image Generation Tool.
 * Uses Google's Imagen 3 model to generate images from text prompts.
 * Requires GEMINI_API_KEY in the environment.
 */
export const geminiImageTool: ToolDefinition = {
    name: "generate_image_gemini",
    description:
        "Generates a high-quality image using Google's Gemini Imagen 3 model based on a text prompt. " +
        "Returns the local file path to the generated image. " +
        "Use when the user asks to create, generate, or draw an image and you want to use Gemini's image generation.",
    inputSchema: {
        type: "object",
        properties: {
            prompt: {
                type: "string",
                description: "A detailed description of the image to generate.",
            },
            aspect_ratio: {
                type: "string",
                description:
                    "Aspect ratio of the image. Options: '1:1' (square, default), '16:9' (landscape widescreen), '9:16' (portrait), '4:3' (landscape), '3:4' (portrait). Use '16:9' for wallpapers, '1:1' for posts.",
            },
        },
        required: ["prompt"],
    },
    execute: async (args: Record<string, unknown>): Promise<string> => {
        const { prompt, aspect_ratio } = args as {
            prompt: string;
            aspect_ratio?: string;
        };

        if (!config.geminiApiKey) {
            return JSON.stringify({
                status: "error",
                message:
                    "GEMINI_API_KEY is not configured. Please add it to your .env file.",
            });
        }

        // Validate aspect_ratio
        const validRatios = ["1:1", "16:9", "9:16", "4:3", "3:4"];
        const ratio =
            aspect_ratio && validRatios.includes(aspect_ratio)
                ? aspect_ratio
                : "1:1";

        try {
            console.log(
                `🎨 Generating image with Gemini Imagen 3 (${ratio}): "${prompt.slice(0, 80)}${prompt.length > 80 ? "…" : ""}"`
            );

            const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

            const response = await ai.models.generateImages({
                model: "imagen-3.0-generate-002",
                prompt,
                config: {
                    numberOfImages: 1,
                    aspectRatio: ratio,
                    outputMimeType: "image/png",
                },
            });

            const imageData =
                response.generatedImages?.[0]?.image?.imageBytes;

            if (!imageData) {
                throw new Error(
                    "No image data returned from Gemini Imagen."
                );
            }

            // imageBytes is a base64 string
            const buffer = Buffer.from(imageData as string, "base64");

            // Save to /tmp — writable in all environments including Railway
            const storageDir = tmpdir();
            await mkdir(storageDir, { recursive: true });

            const filename = `gemini_${Date.now()}_${randomUUID().slice(0, 8)}.png`;
            const filepath = join(storageDir, filename);
            await writeFile(filepath, buffer);

            console.log(`✅ Gemini image saved to: ${filepath}`);

            return JSON.stringify({
                status: "success",
                path: filepath,
                filename,
                model: "imagen-3.0-generate-002",
                aspectRatio: ratio,
                message: `[IMAGE_GENERATED:${filepath}] Image generated successfully with Gemini Imagen 3.`,
            });
        } catch (error) {
            console.error("❌ Gemini Image Generation error:", error);
            return JSON.stringify({
                status: "error",
                message: `Failed to generate image: ${
                    error instanceof Error ? error.message : String(error)
                }`,
            });
        }
    },
};
