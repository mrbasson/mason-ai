import Parser from 'rss-parser';
import { YoutubeTranscript } from 'youtube-transcript';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const parser = new Parser();

const CHANNELS = [
    'https://www.youtube.com/@LiamOttley',
    'https://www.youtube.com/@Itssssss_Jack'
];

const STATE_FILE = path.join(__dirname, '..', 'data', 'youtube_rss_state.json');

// Ensure data directory exists
const dataDir = path.dirname(STATE_FILE);
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

async function getChannelIdFromHandle(handleUrl: string): Promise<string | null> {
    try {
        const response = await fetch(handleUrl);
        const html = await response.text();

        // Try to find the canonical URL or channelId
        const canonicalMatch = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/([^"]+)">/);
        if (canonicalMatch && canonicalMatch[1]) {
            return canonicalMatch[1];
        }

        const metaMatch = html.match(/<meta itemprop="channelId" content="([^"]+)"/);
        if (metaMatch && metaMatch[1]) {
            return metaMatch[1];
        }

        const fallbackMatch = html.match(/"channelId":"([^"]+)"/);
        if (fallbackMatch && fallbackMatch[1]) {
            return fallbackMatch[1];
        }

        return null;
    } catch (e) {
        console.error(`Error fetching channel ID for ${handleUrl}:`, e);
        return null;
    }
}

async function main() {
    console.log('Starting YouTube RSS checker...');

    // Load state
    let state: Record<string, string> = {}; // map of channelUrl -> last seen video ID
    if (fs.existsSync(STATE_FILE)) {
        try {
            state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
        } catch (e) {
            console.error('Error reading state file, starting fresh', e);
        }
    }

    const newData: any[] = [];
    const runTimestamp = new Date().toISOString();

    for (const channelUrl of CHANNELS) {
        console.log(`\nChecking ${channelUrl}...`);

        // Resolve channel ID
        const channelId = await getChannelIdFromHandle(channelUrl);
        if (!channelId) {
            console.error(`Could not resolve channel ID for ${channelUrl}`);
            continue;
        }
        console.log(`Resolved channel ID: ${channelId}`);

        const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
        console.log(`Fetching RSS feed: ${rssUrl}`);

        let feed;
        try {
            feed = await parser.parseURL(rssUrl);
        } catch (e: any) {
            console.error(`Error parsing RSS for ${channelUrl}:`, e.message);
            continue;
        }

        if (!feed.items || feed.items.length === 0) {
            console.log(`No items found in feed for ${channelUrl}`);
            continue;
        }

        const videos = feed.items;
        const lastSeenId = state[channelUrl];

        let newVideos = [];
        for (const video of videos) {
            // video.id usually looks like "yt:video:VIDEO_ID"
            const videoId = video.id?.replace('yt:video:', '') || video.id;

            if (videoId === lastSeenId) {
                console.log(`Reached previously seen video (${videoId}). Stopping here.`);
                break;
            }
            newVideos.push({
                videoId,
                title: video.title,
                link: video.link,
                pubDate: video.pubDate,
                description: video.contentSnippet || video.summary || ''
            });
        }

        // Behavior on first run: If no state exists, we can bootstrap with the latest 1 video
        // to avoid fetching transcripts for their entire channel history.
        if (!lastSeenId) {
            console.log(`No previous state found for ${channelUrl}. Bootstrapping with the latest video.`);
            newVideos = newVideos.slice(0, 1);
        }

        console.log(`Found ${newVideos.length} new videos to process.`);

        for (let i = 0; i < newVideos.length; i++) {
            const video = newVideos[i];
            console.log(`  [${i + 1}/${newVideos.length}] Processing video: ${video.title}`);
            console.log(`  URL: ${video.link}`);

            let transcriptText = '';
            try {
                if (!video.link) throw new Error('No video link found');
                const transcript = await YoutubeTranscript.fetchTranscript(video.link);
                transcriptText = transcript.map(t => t.text).join(' ');
                console.log(`  Transcript fetched (${transcriptText.length} characters)`);
            } catch (e: any) {
                console.error(`  Could not fetch transcript:`, e.message);
                transcriptText = `[Transcript Error: ${e.message}]`;
            }

            newData.push({
                channel: channelUrl,
                title: video.title,
                url: video.link,
                description: video.description,
                publishedAt: video.pubDate,
                transcript: transcriptText,
                fetchedAt: runTimestamp
            });
        }

        // Update state to the newest video in the feed (which is the first item)
        if (videos.length > 0) {
            const newestVideoId = videos[0].id?.replace('yt:video:', '') || videos[0].id;
            if (newestVideoId) {
                state[channelUrl] = newestVideoId;
            }
        }
    }

    if (newData.length > 0) {
        const tempOutputFile = path.join(dataDir, `youtube_extracted_${Date.now()}.json`);
        // Saving the extracted data into a temporary JSON file per request
        fs.writeFileSync(tempOutputFile, JSON.stringify(newData, null, 2));
        console.log(`\nSuccess! Saved ${newData.length} new records to ${tempOutputFile}`);
    } else {
        console.log('\nNo new videos found across all channels.');
    }

    // Save updated state
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
    console.log(`State updated in ${STATE_FILE}`);
}

main().catch(e => {
    console.error('Fatal error:', e);
    process.exit(1);
});
