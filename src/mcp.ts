import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { ToolDefinition } from "./types.js";

/**
 * Interface for the MCP Server configuration we expect in the environment variables
 */
export interface McpServerConfig {
    command: string;
    args: string[];
    env?: Record<string, string>;
}

/**
 * Keeps track of connected MCP clients so we can close them on shutdown
 */
const connectedClients: Client[] = [];

/**
 * Parses the MCP_SERVERS environment variable (expected to be a JSON array of McpServerConfig)
 */
function getMcpServerConfigs(): McpServerConfig[] {
    const raw = process.env.MCP_SERVERS;
    if (!raw) return [];

    try {
        return JSON.parse(raw);
    } catch (err) {
        console.error("❌ Failed to parse MCP_SERVERS environment variable:", err);
        return [];
    }
}

/**
 * Connects to a single MCP server using stdio, fetches its tools, and maps them to our local ToolDefinition format
 */
async function connectToMcpServer(config: McpServerConfig): Promise<ToolDefinition[]> {
    console.log(`🔌 Connecting to MCP server: ${config.command} ${config.args.join(" ")}`);

    const transport = new StdioClientTransport({
        command: config.command,
        args: config.args,
        env: {
            ...Object.fromEntries(Object.entries(process.env).filter(([_, v]) => v !== undefined)) as Record<string, string>,
            ...(config.env || {})
        }
    });

    const client = new Client(
        {
            name: "mason-ai-client",
            version: "1.0.0",
        },
        {
            capabilities: {},
        }
    );

    try {
        await client.connect(transport);
        connectedClients.push(client);

        console.log(`✅ Connected to MCP server. Fetching tools...`);

        // Fetch the tools available on this server
        const toolsResponse = await client.listTools();
        const mcpTools: ToolDefinition[] = [];

        for (const mcpTool of toolsResponse.tools) {
            // Map the MCP tool format to our local ToolDefinition format
            mcpTools.push({
                name: mcpTool.name,
                description: mcpTool.description || `MCP tool: ${mcpTool.name}`,
                // The inputSchema from MCP directly maps to our expected JSON Schema format
                inputSchema: mcpTool.inputSchema as any,
                // Wrapping the execution to forward the request back to the MCP server
                execute: async (args: Record<string, unknown>) => {
                    try {
                        console.log(`📡 Forwarding tool call [${mcpTool.name}] to MCP server...`);
                        const result = await client.callTool({
                            name: mcpTool.name,
                            arguments: args
                        });

                        // MCP results can be complex (e.g. text + images), we'll try to extract the text content
                        let outputString = "";
                        if (result && result.content && Array.isArray(result.content)) {
                            for (const c of result.content) {
                                if (c.type === "text" && "text" in c) {
                                    outputString += c.text + "\n";
                                } else {
                                    outputString += `[Content type: ${c.type}]\n`;
                                }
                            }
                        }

                        // Check if the server marked it as an error
                        if (result.isError) {
                            return JSON.stringify({ error: outputString.trim() || "MCP tool returned an error." });
                        }

                        return JSON.stringify({ result: outputString.trim() || "Success (no text output)" });
                    } catch (err: any) {
                        return JSON.stringify({ error: err.message || String(err) });
                    }
                }
            });
        }

        console.log(`✅ Loaded ${mcpTools.length} tools from MCP server.`);
        return mcpTools;

    } catch (err) {
        console.error(`❌ Failed to connect to MCP server (${config.command}):`, err);
        return [];
    }
}

/**
 * Initializes all configured MCP servers and returns their combined tools
 */
export async function initializeMcpTools(): Promise<ToolDefinition[]> {
    const configs = getMcpServerConfigs();
    if (configs.length === 0) {
        return [];
    }

    console.log(`\n================================`);
    console.log(`🔄 Initializing ${configs.length} MCP servers...`);

    const allMcpTools: ToolDefinition[] = [];

    for (const config of configs) {
        const tools = await connectToMcpServer(config);
        allMcpTools.push(...tools);
    }

    console.log(`================================\n`);
    return allMcpTools;
}

/**
 * Gracefully close all MCP client connections
 */
export async function closeMcpClients() {
    console.log(`\n🛑 Closing MCP server connections...`);
    for (const client of connectedClients) {
        try {
            await client.close();
        } catch (err) {
            console.error("Error closing MCP client:", err);
        }
    }
}
