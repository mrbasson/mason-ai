import { config } from "./config.js";
import { bot } from "./bot.js";
import { initializeMcpTools, closeMcpClients } from "./mcp.js";
import { addTools } from "./tools/index.js";
import { startEmailPoller } from "./email-poller.js";

async function main() {
    console.log("──────────────────────────────────────");
    console.log("  🤖 Mason AI — Level 1 Foundation");
    console.log("──────────────────────────────────────");
    console.log(`  Model:    ${config.model}`);
    console.log(`  Users:    ${config.allowedUserIds.join(", ")}`);
    console.log(`  Max iter: ${config.maxIterations}`);
    console.log("──────────────────────────────────────");
    console.log("");

    try {
        const mcpTools = await initializeMcpTools();
        if (mcpTools.length > 0) {
            addTools(mcpTools);
            console.log(`🔌 Added ${mcpTools.length} MCP tools to Mason AI.`);
        }
    } catch (err) {
        console.error("❌ Failed to initialize MCP tools:", err);
    }

    // Start long-polling (no web server, no exposed ports)
    bot.start({
        onStart: () => {
            console.log("✅ Mason AI is online — listening for messages...");
            // Start background email inbox monitor (only if IMAP is configured)
            startEmailPoller(bot);
        },
    });
}

// Graceful shutdown
function shutdown(signal: string) {
    console.log(`\n🛑 Received ${signal} — shutting down...`);
    closeMcpClients().finally(() => {
        bot.stop();
        process.exit(0);
    });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

main().catch((err) => {
    console.error("💥 Fatal error:", err);
    process.exit(1);
});
