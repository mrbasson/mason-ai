import { google } from "googleapis";
import * as http from "http";
import * as url from "url";
import * as readline from "readline/promises";

// 1. Setup minimal OAuth2 config from CLI or .env
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
});

const SCOPES = ["https://www.googleapis.com/auth/gmail.send"];
let PORT = 3000;

async function main() {
    console.log("========================================");
    console.log("   GMAIL OAUTH REFRESH TOKEN SCRIPT");
    console.log("========================================\n");
    console.log("Before starting, ensure you have a Google Cloud Project with the Gmail API enabled.");
    console.log("You also need an OAuth 2.0 Web Client ID authorized for 'http://localhost:3000/oauth2callback'.\n");

    const clientId = await rl.question("Enter your Google Client ID: ");
    const clientSecret = await rl.question("Enter your Google Client Secret: ");

    if (!clientId || !clientSecret) {
        console.error("❌ Client ID and Secret are required.");
        process.exit(1);
    }

    const oauth2Client = new google.auth.OAuth2(
        clientId.trim(),
        clientSecret.trim(),
        `http://localhost:${PORT}/oauth2callback`
    );

    const authUrl = oauth2Client.generateAuthUrl({
        access_type: "offline",
        prompt: "consent", // Force consent so it always generates a refresh token
        scope: SCOPES,
    });

    console.log("\n========================================");
    console.log("1. Click this link to authorize the app:");
    console.log(authUrl);
    console.log("========================================\n");
    console.log("Waiting for authorization...");

    // Create a temporary local server to catch the callback
    const server = http.createServer(async (req, res) => {
        try {
            if (req.url && req.url.startsWith("/oauth2callback")) {
                const qs = new url.URL(req.url, `http://localhost:${PORT}`).searchParams;
                const code = qs.get("code");

                if (code) {
                    res.writeHead(200, { "Content-Type": "text/html" });
                    res.end("<h1>Authentication successful!</h1><p>You can close this tab and return to the terminal.</p>");

                    console.log("\n✅ Authorization code received! Exchanging for tokens...\n");

                    const { tokens } = await oauth2Client.getToken(code);

                    if (tokens.refresh_token) {
                        console.log("🎉 SUCCESS! Here is your Refresh Token:\n");
                        console.log(`GMAIL_REFRESH_TOKEN=${tokens.refresh_token}\n`);
                        console.log("Save this inside your .env file along with your Client ID and Secret!");
                    } else {
                        console.log("⚠️ No refresh token was returned. Did you already authorize this app?");
                        console.log("If yes, go to Google Account Security -> Revoke Access, and try again.");
                    }

                    rl.close();
                    server.close();
                    process.exit(0);
                }
            }
        } catch (error) {
            console.error("❌ Error retrieving token:", error);
            res.writeHead(500, { "Content-Type": "text/plain" });
            res.end("Authentication failed. Check terminal for details.");
            process.exit(1);
        }
    });

    server.listen(PORT, () => {
        // Listening on port 3000
    });
}

main().catch(console.error);
