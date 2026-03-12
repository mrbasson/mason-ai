import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
import { config } from "../config.js";
import type { ToolDefinition } from "../types.js";

// ─── Nodemailer SMTP Transporter ────────────────────────────────────────────

function createTransporter() {
    return nodemailer.createTransport({
        host: config.emailSmtpHost,
        port: config.emailSmtpPort,
        secure: config.emailSmtpPort === 465, // true for 465, false for 587
        auth: {
            user: config.emailSmtpUser,
            pass: config.emailSmtpPass,
        },
    });
}

// ─── Tool: send_email ────────────────────────────────────────────────────────

export const sendEmailTool: ToolDefinition = {
    name: "send_email",
    description:
        "Sends an email from the user's business email account via SMTP. Use when the user asks to send, compose, or reply to an email.",
    inputSchema: {
        type: "object",
        properties: {
            to: {
                type: "string",
                description: "Recipient email address (or comma-separated list).",
            },
            subject: {
                type: "string",
                description: "Subject line of the email.",
            },
            body: {
                type: "string",
                description: "Body of the email as plain text.",
            },
            cc: {
                type: "string",
                description: "Optional CC email address(es), comma-separated.",
            },
        },
        required: ["to", "subject", "body"],
    },
    execute: async (args: Record<string, unknown>): Promise<string> => {
        const { to, subject, body, cc } = args as {
            to: string;
            subject: string;
            body: string;
            cc?: string;
        };

        if (!config.emailSmtpHost || !config.emailSmtpUser || !config.emailSmtpPass) {
            return JSON.stringify({
                status: "error",
                message: "SMTP credentials are not configured. Please set EMAIL_SMTP_HOST, EMAIL_SMTP_USER, and EMAIL_SMTP_PASS in your environment.",
            });
        }

        try {
            const transporter = createTransporter();
            const info = await transporter.sendMail({
                from: `"${config.emailFromName}" <${config.emailFrom}>`,
                to,
                cc: cc ?? undefined,
                subject,
                text: body,
            });

            return JSON.stringify({
                status: "success",
                messageId: info.messageId,
                message: `Email successfully sent to ${to}.`,
            });
        } catch (error) {
            console.error("❌ send_email tool error:", error);
            return JSON.stringify({
                status: "error",
                message: `Failed to send email: ${error instanceof Error ? error.message : String(error)}`,
            });
        }
    },
};

// ─── Tool: check_email ───────────────────────────────────────────────────────

export const checkEmailTool: ToolDefinition = {
    name: "check_email",
    description:
        "Checks the inbox for recent emails and returns a summary list (from, subject, date, uid). Use when the user asks to check, list, or look at their emails.",
    inputSchema: {
        type: "object",
        properties: {
            limit: {
                type: "number",
                description: "Maximum number of emails to return (default 10, max 50).",
            },
            unread_only: {
                type: "boolean",
                description: "If true, only return unread emails. Default is false.",
            },
        },
        required: [],
    },
    execute: async (args: Record<string, unknown>): Promise<string> => {
        const limit = Math.min(Number(args.limit ?? 10), 50);
        const unreadOnly = Boolean(args.unread_only ?? false);

        if (!config.emailImapHost || !config.emailImapUser || !config.emailImapPass) {
            return JSON.stringify({
                status: "error",
                message: "IMAP credentials are not configured. Please set EMAIL_IMAP_HOST, EMAIL_IMAP_USER, and EMAIL_IMAP_PASS in your environment.",
            });
        }

        const client = new ImapFlow({
            host: config.emailImapHost,
            port: 993,
            secure: true,
            auth: {
                user: config.emailImapUser,
                pass: config.emailImapPass,
            },
            logger: false,
        });

        try {
            await client.connect();
            const lock = await client.getMailboxLock("INBOX");
            const emails: Array<{
                uid: number;
                from: string;
                subject: string;
                date: string;
                unread: boolean;
            }> = [];

            try {
                // Use UID search, get last `limit` results
                const uids = await client.search(
                    unreadOnly ? ({ seen: false } as any) : { all: true },
                    { uid: true }
                ) as number[];
                const recentUids = uids.slice(-limit).reverse(); // newest first

                for await (const msg of client.fetch(
                    recentUids.length > 0 ? recentUids.join(",") : "1:*",
                    { envelope: true, flags: true, uid: true },
                    { uid: true }
                )) {
                    if (recentUids.length === 0) break;
                    const from = msg.envelope?.from?.[0];
                    emails.push({
                        uid: msg.uid,
                        from: from
                            ? `${from.name ?? ""} <${from.address}>`.trim()
                            : "Unknown",
                        subject: msg.envelope?.subject ?? "(no subject)",
                        date: msg.envelope?.date?.toISOString() ?? "",
                        unread: !msg.flags?.has("\\Seen"),
                    });
                }
            } finally {
                lock.release();
            }

            await client.logout();

            return JSON.stringify({
                status: "success",
                count: emails.length,
                emails,
            });
        } catch (error) {
            console.error("❌ check_email tool error:", error);
            try { await client.logout(); } catch { /* ignore */ }
            return JSON.stringify({
                status: "error",
                message: `Failed to fetch emails: ${error instanceof Error ? error.message : String(error)}`,
            });
        }
    },
};

// ─── Tool: read_email ────────────────────────────────────────────────────────

export const readEmailTool: ToolDefinition = {
    name: "read_email",
    description:
        "Reads the full body of a specific email by its UID (from check_email results). Use when the user wants to read, open, or see the contents of a specific email.",
    inputSchema: {
        type: "object",
        properties: {
            uid: {
                type: "number",
                description: "The UID of the email to read, as returned by check_email.",
            },
        },
        required: ["uid"],
    },
    execute: async (args: Record<string, unknown>): Promise<string> => {
        const uid = Number(args.uid);

        if (!config.emailImapHost || !config.emailImapUser || !config.emailImapPass) {
            return JSON.stringify({
                status: "error",
                message: "IMAP credentials are not configured.",
            });
        }

        const client = new ImapFlow({
            host: config.emailImapHost,
            port: 993,
            secure: true,
            auth: {
                user: config.emailImapUser,
                pass: config.emailImapPass,
            },
            logger: false,
        });

        try {
            await client.connect();
            const lock = await client.getMailboxLock("INBOX");

            let result: {
                uid: number;
                from: string;
                to: string;
                subject: string;
                date: string;
                body: string;
            } | null = null;

            try {
                for await (const msg of client.fetch(
                    uid.toString(),
                    { envelope: true, source: true },
                    { uid: true }
                )) {
                    const raw = msg.source?.toString() ?? "";

                    // Extract plain text body from raw email (simple extraction)
                    let body = raw;

                    // Try to find plain text part after headers
                    const bodyStart = raw.indexOf("\r\n\r\n");
                    if (bodyStart !== -1) {
                        body = raw.slice(bodyStart + 4);
                    }

                    // Strip quoted-printable encoding artifacts for readability
                    body = body
                        .replace(/=\r\n/g, "")
                        .replace(/=([0-9A-F]{2})/gi, (_, hex) =>
                            String.fromCharCode(parseInt(hex, 16))
                        )
                        .slice(0, 4000); // Cap to avoid massive context usage

                    const from = msg.envelope?.from?.[0];
                    const to = msg.envelope?.to?.[0];

                    result = {
                        uid: msg.uid,
                        from: from ? `${from.name ?? ""} <${from.address}>`.trim() : "Unknown",
                        to: to ? `${to.name ?? ""} <${to.address}>`.trim() : "Unknown",
                        subject: msg.envelope?.subject ?? "(no subject)",
                        date: msg.envelope?.date?.toISOString() ?? "",
                        body,
                    };
                }
            } finally {
                lock.release();
            }

            await client.logout();

            if (!result) {
                return JSON.stringify({ status: "error", message: `Email with UID ${uid} not found.` });
            }

            return JSON.stringify({ status: "success", email: result });
        } catch (error) {
            console.error("❌ read_email tool error:", error);
            try { await client.logout(); } catch { /* ignore */ }
            return JSON.stringify({
                status: "error",
                message: `Failed to read email: ${error instanceof Error ? error.message : String(error)}`,
            });
        }
    },
};
