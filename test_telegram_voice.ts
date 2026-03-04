import { transcribeAudio } from "./src/voice.js";
import { config } from "./src/config.js";

async function main() {
    console.log("Starting Telegram voice simulation...");

    // Test the transcription method directly. We'll simulate a fake URL failure first
    // to make sure errors are logged correctly.

    const fakeFileUrl = `https://api.telegram.org/file/bot${config.telegramBotToken}/voice/fake_file.ogg`;
    console.log("URL:", fakeFileUrl.replace(config.telegramBotToken, "<HIDDEN>"));

    try {
        const text = await transcribeAudio(fakeFileUrl);
        console.log("Success! Text:", text);
    } catch (err) {
        console.error("Test failed as expected when using fake URL. Error details:");
        console.error(err);
    }
}

main();
