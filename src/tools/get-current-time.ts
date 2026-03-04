import type { ToolDefinition } from "../types.js";

export const getCurrentTimeTool: ToolDefinition = {
    name: "get_current_time",
    description:
        "Get the current date and time. Optionally specify a timezone (IANA format, e.g. 'America/New_York').",
    inputSchema: {
        type: "object",
        properties: {
            timezone: {
                type: "string",
                description:
                    "IANA timezone string (e.g. 'Europe/London', 'America/New_York'). Defaults to the system timezone if omitted.",
            },
        },
        required: [],
    },

    async execute(input: Record<string, unknown>): Promise<string> {
        const timezone = (input.timezone as string) || undefined;

        const now = new Date();

        try {
            const formatted = now.toLocaleString("en-US", {
                timeZone: timezone,
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                timeZoneName: "long",
            });

            return JSON.stringify({
                iso: now.toISOString(),
                formatted,
                timezone: timezone ?? "system default",
                unix: now.getTime(),
            });
        } catch {
            return JSON.stringify({
                error: `Invalid timezone: "${timezone}". Use IANA format like "America/New_York".`,
            });
        }
    },
};
