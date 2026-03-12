import { ImapFlow } from "imapflow";
import type { Bot } from "grammy";
import { config } from "./config.js";

// ─── Importance Keywords ─────────────────────────────────────────────────────

const IMPORTANCE_KEYWORDS = [
    "urgent",
    "action required",
    "invoice",
    "contract",
    "deadline",
    "overdue",
    "payment",
    "legal",
    "court",
    "warning",
    "alert",
    "critical",
    "immediately",
    "asap",
    "follow up",
    "important",
];

function isImportant(subject: string, from: string): boolean {
    const text = `${subject} ${from}`.toLowerCase();
    return IMPORTANCE_KEYWORDS.some((kw) => text.includes(kw));
}

// ─── State: track last seen UID to avoid duplicate notifications ──────────────

let lastSeenUid = 0;

// ─── Core polling function ───────────────────────────────────────────────────

async function pollInbox(bot: Bot): Promise<void> {
    if (!config.emailImapHost || !config.emailImapUser || !config.emailImapPass) {
        return; // IMAP not configured — skip silently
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

        try {
            // Fetch all unseen messages
            const uids = await client.search({ seen: false } as any, { uid: true }) as number[];

            // Only process ones we haven't notified about yet
            const newUids: number[] = lastSeenUid > 0
                ? uids.filter((uid: number) => uid > lastSeenUid)
                : uids;

            if (newUids.length === 0) return;

            // Mark the highest UID we've seen
            const maxUid = Math.max(...newUids);

            const importantEmails: Array<{
                uid: number;
                from: string;
                subject: string;
                date: string;
            }> = [];

            for await (const msg of client.fetch(
                newUids.join(","),
                { envelope: true },
                { uid: true }
            )) {
                const from = msg.envelope?.from?.[0];
                const fromStr = from
                    ? `${from.name ?? ""} <${from.address}>`.trim()
                    : "Unknown";
                const subject = msg.envelope?.subject ?? "(no subject)";
                const date = msg.envelope?.date?.toISOString() ?? "";

                if (isImportant(subject, fromStr)) {
                    importantEmails.push({ uid: msg.uid, from: fromStr, subject, date });
                }
            }

            // Update last seen AFTER fetching (even if no important ones)
            lastSeenUid = maxUid;

            if (importantEmails.length === 0) return;

            // Build notification message
            const lines = [
                `📬 *Important email${importantEmails.length > 1 ? "s" : ""} received:*`,
                "",
                ...importantEmails.map((e) =>
                    `*From:* ${escapeMarkdown(e.from)}\n*Subject:* ${escapeMarkdown(e.subject)}\n*UID:* \`${e.uid}\``
                ),
                "",
                `💡 Tip: ask me to _read email ${importantEmails[0]?.uid}_ for details.`,
            ];

            const text = lines.join("\n");

            // Notify all allowed users on Telegram
            for (const userId of config.allowedUserIds) {
                try {
                    await bot.api.sendMessage(userId, text, { parse_mode: "Markdown" });
                } catch (err) {
                    console.error(`❌ Email poller: failed to notify user ${userId}:`, err);
                }
            }

            console.log(`📬 Email poller: notified about ${importantEmails.length} important email(s).`);
        } finally {
            lock.release();
        }

        await client.logout();
    } catch (error) {
        console.error("❌ Email poller error:", error);
        try { await client.logout(); } catch { /* ignore */ }
    }
}

function escapeMarkdown(text: string): string {
    return text.replace(/[_*[\]()~`>#+\-=|{}.!]/g, "\\$&");
}

// ─── Start the poller ─────────────────────────────────────────────────────────

const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

export function startEmailPoller(bot: Bot): void {
    if (!config.emailImapHost || !config.emailImapUser || !config.emailImapPass) {
        console.log("📭 Email poller: IMAP not configured — inbox monitoring disabled.");
        return;
    }

    console.log(
        `📬 Email poller started — checking inbox every ${POLL_INTERVAL_MS / 60000} minutes.`
    );

    // Initial check after 30 seconds (give bot time to fully start)
    setTimeout(async () => {
        await pollInbox(bot);
        // Then repeat on interval
        setInterval(() => pollInbox(bot), POLL_INTERVAL_MS);
    }, 30_000);
}
