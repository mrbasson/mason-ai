import { ai } from "../agent.js";
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { ToolDefinition } from "../types.js";

/**
 * Nano Banana Image Generation Tool.
 * Uses Gemini's Imagen model to generate images from text prompts.
 */
export const imageGenerationTool: ToolDefinition = {
    name: "generate_image",
    description:
        "Generates a high-quality image based on a text prompt using Nano Banana (Imagen). " +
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

            // Use the Vertex AI SDK pattern found in agent.ts
            const result = await ai.models.generateContent({
                model: "imagen-3.0-generate-001",
                contents: [{ role: "user", parts: [{ text: prompt }] }],
            });
            // In this SDK (Vertex AI for Node), the result contains candidates directly
            const response = result;

            const candidate = response.candidates?.[0];
            const part = candidate?.content?.parts?.[0];

            if (!part || !part.inlineData || !part.inlineData.data) {
                // If there's no image data, check for text (which might be an error message)
                const textPart = candidate?.content?.parts?.find(p => p.text);
                const errorMsg = textPart?.text || "No image data or error details returned from the model.";
                throw new Error(errorMsg);
            }

            const base64Data = part.inlineData.data;
            const buffer = Buffer.from(base64Data, "base64");

            const filename = `image_${Date.now()}_${randomUUID().slice(0, 8)}.png`;
            const storageDir = resolve("data/images");
            const filepath = join(storageDir, filename);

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
