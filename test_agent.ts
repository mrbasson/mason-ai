import { runAgentLoop } from "./src/agent.js";
import { config } from "./src/config.js";

async function test() {
    console.log("Starting Agent Loop Test...");
    const { ai } = await import("./src/agent.js");
    console.log("AI Object Keys:", Object.keys(ai));
    if ((ai as any).models) {
        console.log("AI Models Keys:", Object.keys((ai as any).models));
    }
    const userId = config.allowedUserIds[0] || 0;
    try {
        const result = await runAgentLoop("Hello! Can you hear me?", [], userId);
        console.log("Agent Reply:", result.reply);
    } catch (error: any) {
        console.error("Test Failed with Error:");
        console.error("Name:", error.name);
        console.error("Message:", error.message);
        console.error("Status:", error.status);
        if (error.response) {
            console.error("Response Data:", JSON.stringify(error.response, null, 2));
        }
        // Log all own properties of error to find hidden details
        console.error("All Error properties:", Object.getOwnPropertyNames(error));
        for (const prop of Object.getOwnPropertyNames(error)) {
            console.error(`${prop}:`, error[prop]);
        }
    }
}

test();
