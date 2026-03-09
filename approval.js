import fs from 'fs';
import readline from 'readline';

const args = process.argv.slice(2);
if (args.length === 0) {
    console.error("Usage: node approval.js <drafted_content_or_file>");
    process.exit(1);
}

let content = args[0];

// Check if the argument is a file path and read it
try {
    if (fs.existsSync(content)) {
        content = fs.readFileSync(content, 'utf-8');
    }
} catch (error) {
    // It's probably just a string passed directly, which is fine
}

console.log("===============================================================");
console.log("                       DRAFTED CONTENT                         ");
console.log("===============================================================");
console.log(content);
console.log("===============================================================");
console.log("\nPlease review the drafted content above.");
console.log("Type 'approve' to proceed, or provide your feedback/revisions.");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

rl.question('Agent/User Reply: ', (answer) => {
    const reply = answer.trim();

    if (reply.toLowerCase() === 'approve') {
        console.log("✅ Content approved. Proceeding...");
        process.exit(0);
    } else {
        console.log("❌ Feedback received:", reply);
        fs.writeFileSync('feedback.txt', reply);
        process.exit(1);
    }
});
