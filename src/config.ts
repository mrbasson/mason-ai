import "dotenv/config";

export interface Config {
    telegramBotToken: string;
    geminiApiKey: string;
    allowedUserIds: number[];
    model: string;
    maxIterations: number;
    pineconeApiKey: string;
    pineconeIndex: string;
    openaiApiKey: string;
    gmailClientId: string;
    gmailClientSecret: string;
    gmailRefreshToken: string;
    gmailFromAddress: string;
    xApiKey: string;
    xApiSecret: string;
    xAccessToken: string;
    xAccessSecret: string;
    invoiceGeneratorApiKey: string;
    // Business email (SMTP + IMAP)
    emailFrom: string;
    emailFromName: string;
    emailSmtpHost: string;
    emailSmtpPort: number;
    emailSmtpUser: string;
    emailSmtpPass: string;
    emailImapHost: string;
    emailImapUser: string;
    emailImapPass: string;
}

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        console.error(`❌ Missing required environment variable: ${name}`);
        console.error(`   Copy .env.example to .env and fill in your values.`);
        process.exit(1);
    }
    return value;
}

function parseUserIds(raw: string): number[] {
    return raw
        .split(",")
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
        .map((id) => {
            const num = Number(id);
            if (isNaN(num)) {
                console.error(`❌ Invalid user ID: "${id}" — must be a number.`);
                process.exit(1);
            }
            return num;
        });
}

export const config: Config = {
    telegramBotToken: requireEnv("TELEGRAM_BOT_TOKEN"),
    geminiApiKey: process.env.GEMINI_API_KEY ?? "",
    allowedUserIds: parseUserIds(requireEnv("ALLOWED_USER_IDS")),
    model: process.env.MODEL ?? "gpt-4o-mini",
    maxIterations: Number(process.env.MAX_ITERATIONS ?? "10"),
    pineconeApiKey: requireEnv("PINECONE_API_KEY"),
    pineconeIndex: process.env.PINECONE_INDEX ?? "mason-memory",
    openaiApiKey: requireEnv("OPENAI_API_KEY"),
    gmailClientId: process.env.GMAIL_CLIENT_ID ?? "",
    gmailClientSecret: process.env.GMAIL_CLIENT_SECRET ?? "",
    gmailRefreshToken: process.env.GMAIL_REFRESH_TOKEN ?? "",
    gmailFromAddress: process.env.GMAIL_FROM_ADDRESS ?? "",
    xApiKey: process.env.X_API_KEY ?? "",
    xApiSecret: process.env.X_API_SECRET ?? "",
    xAccessToken: process.env.X_ACCESS_TOKEN ?? "",
    xAccessSecret: process.env.X_ACCESS_SECRET ?? "",
    invoiceGeneratorApiKey: process.env.INVOICE_GENERATOR_API_KEY ?? "",
    // Business email
    emailFrom: process.env.EMAIL_FROM ?? "",
    emailFromName: process.env.EMAIL_FROM_NAME ?? "Mason AI",
    emailSmtpHost: process.env.EMAIL_SMTP_HOST ?? "",
    emailSmtpPort: Number(process.env.EMAIL_SMTP_PORT ?? "587"),
    emailSmtpUser: process.env.EMAIL_SMTP_USER ?? "",
    emailSmtpPass: process.env.EMAIL_SMTP_PASS ?? "",
    emailImapHost: process.env.EMAIL_IMAP_HOST ?? "",
    emailImapUser: process.env.EMAIL_IMAP_USER ?? "",
    emailImapPass: process.env.EMAIL_IMAP_PASS ?? "",
};
