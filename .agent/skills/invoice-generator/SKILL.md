---
name: invoice-generator
description: Generates a professional branded PDF invoice for Voizz Technology (PTY) LTD using the Invoice Generator API. Company details, logo, South African VAT (15%), and ZAR currency are pre-configured. The agent only needs the client name and line items to produce a complete invoice.
---

# Invoice Generator — Voizz Technology (PTY) LTD

You have access to the `generate_invoice` tool which produces a fully branded PDF invoice and sends it back to the user on Telegram.

## Company Defaults (pre-configured — never ask the user for these)

| Field | Value |
|---|---|
| **Company Name** | Voizz Technology (PTY) LTD |
| **Registration** | 2024/XXXXXX/07 |
| **VAT Number** | 4XXXXXXXXX |
| **Country** | South Africa |
| **Currency** | ZAR (South African Rand) |
| **VAT Rate** | 15% |
| **Logo** | Voizz AI logo (pre-loaded) |
| **Default Notes** | "Thank you for your business! Payment is due within the stated terms." |
| **Default Terms** | "EFT payment | Please use the invoice number as your reference." |

## Trigger Phrases

Activate this skill when the user says things like:
- "Generate an invoice for..."
- "Create an invoice for [client]"
- "Invoice [client name] for [amount]"
- "Send me an invoice"
- "Make me an invoice"
- "Can you bill [client]?"

## What to Ask the User (if not provided)

You only need to ask for information that is missing. Always try to extract as much as possible from what the user said:

1. **Client name / company** — required
2. **Line items** — required: what service/product, quantity, and unit price (excl. VAT)
3. **Invoice number** — optional (default: 1)
4. **Invoice date** — optional (default: today)
5. **Due date** — optional
6. **Client address or VAT number** — optional (include as `client_details` if provided)

## Execution Steps

1. Collect the above information from the user's message or by asking.
2. Call `generate_invoice` with all available parameters.
3. The tool returns a `filePath` to a PDF file on disk.
4. Send the PDF file to the user as a Telegram document attachment using the file path.
5. Confirm success: "✅ Your invoice has been generated and sent!"

## Example Invocations

**Simple invoice:**
> "Invoice Acme Corp for 5 hours of consulting at R1 500/hour"

```json
{
  "client_name": "Acme Corp",
  "invoice_number": "INV-001",
  "date": "21 Mar 2026",
  "due_date": "4 Apr 2026",
  "items": [
    { "name": "Consulting Services", "quantity": 5, "unit_cost": 1500 }
  ]
}
```

**Multi-line invoice with client details:**
> "Create invoice INV-042 for TechStart (PTY) LTD, VAT 4012345678, for website development R25000 and hosting setup R3000, due 15 April"

```json
{
  "client_name": "TechStart (PTY) LTD",
  "client_details": "VAT: 4012345678",
  "invoice_number": "INV-042",
  "date": "21 Mar 2026",
  "due_date": "15 Apr 2026",
  "items": [
    { "name": "Website Development", "quantity": 1, "unit_cost": 25000 },
    { "name": "Hosting Setup", "quantity": 1, "unit_cost": 3000 }
  ]
}
```

## Required Environment Variables

```
INVOICE_GENERATOR_API_KEY=your_key_here
```

Get a free API key (100 invoices/month) at: https://invoice-generator.com/developers

If the key is missing, inform the user to add `INVOICE_GENERATOR_API_KEY` to their `.env` file.

## Behaviour Guidelines

- **Never ask for company details** — they are hardcoded (Voizz Technology PTY LTD).
- **Always apply 15% VAT** unless the user explicitly says "no VAT" or "VAT exclusive".
- **Default currency is ZAR** unless user says otherwise.
- **Always send the PDF** as a file attachment on Telegram — do not just give a file path in text.
- **Auto-format dates** in human-readable South African style (e.g. "21 Mar 2026").
- If the user doesn't specify a due date, suggest 14 days from today.
