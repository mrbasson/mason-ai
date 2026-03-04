import { TwitterApi } from "twitter-api-v2";
import { config } from "../config.js";
import type { ToolDefinition } from "../types.js";

export const postTweetTool: ToolDefinition = {
    name: "post_tweet",
    description:
        "Posts a new tweet to the user's X.com (Twitter) account. Can optionally include an image if an imagePath is provided. " +
        "Use this tool ONLY when the user explicitly asks you to post to X/Twitter.",
    inputSchema: {
        type: "object",
        properties: {
            text: {
                type: "string",
                description: "The exact text content of the tweet to post (max 280 characters).",
            },
            imagePath: {
                type: "string",
                description: "Optional absolute path to an image file to attach to the tweet.",
            },
        },
        required: ["text"],
    },
    execute: async (args: Record<string, unknown>): Promise<string> => {
        const { text, imagePath } = args as { text: string; imagePath?: string };

        // Verify credentials exist
        if (
            !config.xApiKey ||
            !config.xApiSecret ||
            !config.xAccessToken ||
            !config.xAccessSecret
        ) {
            return JSON.stringify({
                status: "error",
                message: "Missing X API credentials. Please tell the user to configure X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, and X_ACCESS_SECRET in their .env file.",
            });
        }

        try {
            // Initialize the Twitter client per-invocation
            const client = new TwitterApi({
                appKey: config.xApiKey,
                appSecret: config.xApiSecret,
                accessToken: config.xAccessToken,
                accessSecret: config.xAccessSecret,
            });

            let mediaId: string | undefined;

            // If an image path is provided, upload it first
            if (imagePath) {
                console.log(`📸 Uploading media to X: ${imagePath}...`);
                // Media upload must use v1.1 API in most libraries
                mediaId = await client.v1.uploadMedia(imagePath);
                console.log(`✅ Media uploaded. ID: ${mediaId}`);
            }

            // Use the v2 API to post a tweet
            const rwClient = client.readWrite;
            const tweetParams: any = { text };

            if (mediaId) {
                tweetParams.media = { media_ids: [mediaId] };
            }

            const { data } = await rwClient.v2.tweet(tweetParams);

            return JSON.stringify({
                status: "success",
                messageId: data.id,
                message: `Tweet successfully posted to X.com!${imagePath ? " (With image attached)" : ""} Text: "${data.text}"`,
            });
        } catch (error) {
            console.error("❌ X.com Tool Error:", error);

            return JSON.stringify({
                status: "error",
                message: `Failed to post tweet: ${error instanceof Error ? error.message : String(error)}`,
            });
        }
    },
};
