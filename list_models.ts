import { config } from "./src/config.js";

async function main() {
    try {
        console.log("Fetching models...");
        const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${config.geminiApiKey}`;
        const res = await fetch(url);
        if (!res.ok) {
            throw new Error(`API error: ${res.status} ${res.statusText}`);
        }
        const data = await res.json() as { models: Array<{ name: string; displayName: string }> };
        console.log("Available Models:");
        for (const model of data.models) {
            console.log(`- ${model.name} (${model.displayName})`);
        }
    } catch (error: any) {
        console.error("Failed to list models:");
        console.error(error.message || error);
    }
}

main();
