import { google } from "googleapis";
import { config } from "../config.js";
import type { ToolDefinition } from "../types.js";

// Initialize OAuth2 client
const oauth2Client = new google.auth.OAuth2(
    config.gmailClientId,
    config.gmailClientSecret
);

// Set credentials permanently using the offline refresh token
oauth2Client.setCredentials({
    refresh_token: config.gmailRefreshToken,
});

// Initialize Gmail API client
const gmail = google.gmail({ version: "v1", auth: oauth2Client });

export const sendEmailTool: ToolDefinition = {
    name: "send_email",
    description:
        "Sends an email from the user's Gmail account to a recipient. Use this tool ONLY when you need to send an email on behalf of the user.",
    inputSchema: {
        type: "object",
        properties: {
            to: {
                type: "string",
                description: "The recipient's email address.",
            },
            subject: {
                type: "string",
                description: "The subject line of the email.",
            },
            body: {
                type: "string",
                description: "The body content of the email (plain text).",
            },
        },
        required: ["to", "subject", "body"],
    },
    execute: async (args: Record<string, unknown>): Promise<string> => {
        const { to, subject, body } = args as { to: string; subject: string; body: string };

        try {
            // Construct standard email headers
            const utf8Subject = `=?utf-8?B?${Buffer.from(subject).toString("base64")}?=`;
            const messageParts = [
                `From: ${config.gmailFromAddress}`,
                `To: ${to}`,
                `Content-Type: text/plain; charset=utf-8`,
                `MIME-Version: 1.0`,
                `Subject: ${utf8Subject}`,
                "",
                body,
            ];

            const message = messageParts.join("\n");

            // Google requires the raw message to be base64url encoded
            const encodedMessage = Buffer.from(message)
                .toString("base64")
                .replace(/\+/g, "-")
                .replace(/\//g, "_")
                .replace(/=+$/, "");

            const response = await gmail.users.messages.send({
                userId: "me",
                requestBody: {
                    raw: encodedMessage,
                },
            });

            return JSON.stringify({
                status: "success",
                messageId: response.data.id,
                message: `Email successfully sent to ${to}.`,
            });
        } catch (error) {
            console.error("❌ Send Email Tool Error:", error);

            // Check if it's an auth error to provide a better instruction
            if (error instanceof Error && error.message.includes("invalid_grant")) {
                return JSON.stringify({
                    status: "error",
                    message: "Failed to send email. The Gmail Refresh Token is invalid or expired. The user needs to regenerate it.",
                });
            }

            return JSON.stringify({
                status: "error",
                message: `Failed to send email: ${error instanceof Error ? error.message : String(error)}`,
            });
        }
    },
};
