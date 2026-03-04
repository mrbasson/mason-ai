import { config } from "./src/config.js";
import { upsertKnowledge, searchKnowledge } from "./src/pinecone.js";

async function run() {
    console.log("🚀 Testing Pinecone Setup...");
    console.log(`Using Index: ${config.pineconeIndex}`);

    try {
        console.log("\n1️⃣ Upserting Knowledge Chunk...");
        await upsertKnowledge("Test Article", "TypeScript is a strongly typed programming language that builds on JavaScript.");
        console.log("✅ Upsert successful.");

        // Wait a tiny bit for Pinecone eventual consistency
        console.log("\n⏳ Waiting 5 seconds for Pinecone index to update...");
        await new Promise(r => setTimeout(r, 5000));

        console.log("\n2️⃣ Searching Knowledge Namespace...");
        const results = await searchKnowledge("What is TypeScript?", 1);

        console.log("🔍 Search Results:");
        console.log(JSON.stringify(results, null, 2));

        if (results.length > 0 && results[0].metadata.text.includes("TypeScript is a strongly typed")) {
            console.log("\n🎉 PINECONE INTEGRATION SUCCESSFUL!");
        } else {
            console.log("\n⚠️ Upsert worked but search didn't return the exact item (or at all). Check index dimensions (should be 768).");
        }
    } catch (err) {
        console.error("\n❌ Error during Pinecone test:");
        console.error(err);
    }
}

run();
