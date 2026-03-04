import { TwitterApi } from "twitter-api-v2";
import { config } from "./src/config.js";

async function main() {
    console.log("========================================");
    console.log("   TESTING X.COM (TWITTER) CREDENTIALS");
    console.log("========================================\n");

    // Verify credentials exist
    if (
        !config.xApiKey ||
        !config.xApiSecret ||
        !config.xAccessToken ||
        !config.xAccessSecret
    ) {
        console.error("❌ Missing X API credentials in .env file.");
        process.exit(1);
    }

    try {
        console.log("Initializing Twitter client...");
        const client = new TwitterApi({
            appKey: config.xApiKey,
            appSecret: config.xApiSecret,
            accessToken: config.xAccessToken,
            accessSecret: config.xAccessSecret,
        });

        const rwClient = client.readWrite;

        console.log("Getting current user info to verify auth...");
        const user = await rwClient.v2.me();
        console.log(`✅ Authenticated successfully as: @${user.data.username}`);

        console.log("\nPosting test tweet...");
        const testText = `Hello world! Testing the Mason AI agent X.com integration. 🤖 Timestamp: ${Date.now()}`;

        const { data } = await rwClient.v2.tweet(testText);
        console.log(`✅ Tweet posted successfully!`);
        console.log(`-> Text: "${data.text}"`);
        console.log(`-> Link: https://x.com/${user.data.username}/status/${data.id}`);

    } catch (error: any) {
        console.error("\n❌ X.com API Test Error:");
        if (error.data) {
            console.error(error.data);
        } else {
            console.error(error.message || String(error));
        }
    }
}

main().catch(console.error);
