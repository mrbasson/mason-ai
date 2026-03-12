---
description: Send, check, and read business emails via SMTP/IMAP with automatic inbox monitoring
---

# Business Email Skill

Mason can send emails, check your inbox, and read specific messages. A background service monitors for important messages and notifies you on Telegram automatically.

## Setup

Add these variables to your `.env` file (see `.env.example` for the full template):

```env
EMAIL_FROM="you@yourdomain.com"
EMAIL_FROM_NAME="Your Name"
EMAIL_SMTP_HOST="smtp.yourdomain.com"
EMAIL_SMTP_PORT="587"
EMAIL_SMTP_USER="you@yourdomain.com"
EMAIL_SMTP_PASS="your_app_password"
EMAIL_IMAP_HOST="imap.yourdomain.com"
EMAIL_IMAP_USER="you@yourdomain.com"
EMAIL_IMAP_PASS="your_app_password"
```

### Gmail

Use an **App Password** (not your Google account password):
1. Google Account → Security → 2-Step Verification → App Passwords
2. Set `EMAIL_SMTP_HOST=smtp.gmail.com` and `EMAIL_IMAP_HOST=imap.gmail.com`

## Tools Available

| Tool | Description |
|---|---|
| `send_email` | Sends an email via SMTP. Supports `to`, `subject`, `body`, optional `cc`. |
| `check_email` | Lists recent inbox messages with `from`, `subject`, `date`, `uid`. |
| `read_email` | Reads the full body of an email by `uid`. |

## Background Inbox Monitor

When IMAP is configured, Mason automatically checks your inbox **every 5 minutes**. If it finds unread emails containing words like `urgent`, `invoice`, `contract`, `deadline`, etc., it sends you a Telegram notification immediately.

## Example Prompts

- *"Send an email to john@example.com with subject 'Meeting tomorrow' and tell him I'll be 10 minutes late."*
- *"Check my email inbox."*
- *"Read email 42."*
- *"Do I have any unread emails?"*
