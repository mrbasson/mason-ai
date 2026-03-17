import { openaiClient } from "../agent.js";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import type { ToolDefinition } from "../types.js";

/**
 * Nano Banana Image Generation Tool.
 * Uses OpenAI DALL-E 3 to generate images from text prompts.
 */
export const imageGenerationTool: ToolDefinition = {
    name: "generate_image",
    description:
        "Generates a high-quality image based on a text prompt using DALL-E 3. " +
        "Returns the local file path to the generated image. Use this tool when the user asks to create, draft, or generate an image.",
    inputSchema: {
        type: "object",
        properties: {
            prompt: {
                type: "string",
                description: "A detailed description of the image to generate.",
            },
        },
        required: ["prompt"],
    },
    execute: async (args: Record<string, unknown>): Promise<string> => {
        const { prompt } = args as { prompt: string };

        try {
            console.log(`🎨 Generating image with prompt: "${prompt}"...`);

            const response = await openaiClient.images.generate({
                model: "dall-e-3",
                prompt: prompt,
                n: 1,
                size: "1024x1024",
                response_format: "b64_json",
            });

            const base64Data = response.data?.[0]?.b64_json;
            if (!base64Data) {
                throw new Error("No image data returned from OpenAI.");
            }

            const buffer = Buffer.from(base64Data, "base64");

            const filename = `image_${Date.now()}_${randomUUID().slice(0, 8)}.png`;
            const storageDir = tmpdir(); // /tmp — writable in all environments including Railway
            const filepath = join(storageDir, filename);

            await mkdir(storageDir, { recursive: true });
            await writeFile(filepath, buffer);

            console.log(`✅ Image saved to: ${filepath}`);

            // Return success with the special marker
            return JSON.stringify({
                status: "success",
                path: filepath,
                filename: filename,
                message: `[IMAGE_GENERATED:${filepath}] Image generated successfully.`,
            });
        } catch (error) {
            console.error("❌ Image Generation Tool Error:", error);
            return JSON.stringify({
                status: "error",
                message: `Failed to generate image: ${error instanceof Error ? error.message : String(error)}`,
            });
        }
    },
};
