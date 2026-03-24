import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { config } from "../config.js";
import type { ToolDefinition } from "../types.js";

// ---------------------------------------------------------------------------
// Voizz Technology (PTY) LTD — persistent company defaults
// These are baked in so the agent never has to ask for them.
// ---------------------------------------------------------------------------
const VOIZZ_DEFAULTS = {
    from: "Voizz Technology (PTY) LTD\nReg No: 2024/XXXXXX/07\nVAT No: 4XXXXXXXXX\nSouth Africa",
    logo: "https://i.ibb.co/NdMKkdq/voizz-logo.png", // hosted via ImgBB public URL
    currency: "zar",
    notes: "Thank you for your business! Payment is due within the stated terms.",
    terms: "EFT payment | Please use the invoice number as your reference.",
    tax_title: "VAT",
    // 15% South African VAT shown as a percentage field
    fields: { tax: "%", discounts: false, shipping: false },
    tax: 15,
};

// Output directory — same folder as the SQLite DB so it survives Railway restarts via the /data volume
const OUTPUT_DIR = process.env.DATABASE_URL
    ? path.dirname(process.env.DATABASE_URL)
    : "/tmp";

interface InvoiceItem {
    name: string;
    quantity: number;
    unit_cost: number;
    description?: string;
}

function buildPayload(args: Record<string, unknown>) {
    const items = args.items as InvoiceItem[];

    const payload: Record<string, unknown> = {
        ...VOIZZ_DEFAULTS,
        to: args.client_name,
        number: args.invoice_number ?? 1,
        date: args.date ?? new Date().toLocaleDateString("en-ZA"),
        due_date: args.due_date,
        items,
        // allow caller overrides
        currency: (args.currency as string | undefined) ?? VOIZZ_DEFAULTS.currency,
        notes: (args.notes as string | undefined) ?? VOIZZ_DEFAULTS.notes,
        terms: (args.terms as string | undefined) ?? VOIZZ_DEFAULTS.terms,
    };

    // Optional: include VAT
    if (args.include_vat !== false) {
        payload.fields = VOIZZ_DEFAULTS.fields;
        payload.tax = VOIZZ_DEFAULTS.tax;
        payload.tax_title = VOIZZ_DEFAULTS.tax_title;
    }

    return payload;
}

function buildClientDetails(name: string, extras?: string): string {
    return extras ? `${name}\n${extras}` : name;
}

function generateFilename(invoiceNumber: string | number): string {
    const safe = String(invoiceNumber).replace(/[^a-zA-Z0-9_-]/g, "-");
    return path.join(OUTPUT_DIR, `invoice-${safe}.pdf`);
}

function callInvoiceApi(payload: Record<string, unknown>): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(payload);

        const options: https.RequestOptions = {
            hostname: "invoice-generator.com",
            path: "/",
            method: "POST",
            headers: {
                "Authorization": `Bearer ${config.invoiceGeneratorApiKey}`,
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(body),
            },
        };

        const req = https.request(options, (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (chunk: Buffer) => chunks.push(chunk));
            res.on("end", () => {
                const full = Buffer.concat(chunks);
                if (res.statusCode && res.statusCode >= 400) {
                    reject(new Error(`Invoice API error ${res.statusCode}: ${full.toString()}`));
                } else {
                    resolve(full);
                }
            });
        });

        req.on("error", reject);
        req.write(body);
        req.end();
    });
}

export const generateInvoiceTool: ToolDefinition = {
    name: "generate_invoice",
    description:
        "Generates a professional PDF invoice branded with the Voizz Technology (PTY) LTD logo and details. " +
        "Calls the Invoice Generator API and saves the PDF to the /data directory. " +
        "Returns the file path so the Telegram bot can send it back to the user. " +
        "South African ZAR currency and 15% VAT are applied by default.",
    inputSchema: {
        type: "object",
        properties: {
            client_name: {
                type: "string",
                description: "Full name or company name of the client being invoiced.",
            },
            client_details: {
                type: "string",
                description: "Optional extra client details (address, VAT number, etc.) to appear below the client name.",
            },
            invoice_number: {
                type: "string",
                description: "Invoice number (e.g. INV-001 or a plain number). Auto-increments from 1 if omitted.",
            },
            date: {
                type: "string",
                description: "Invoice date in human-readable format (e.g. '21 Mar 2026'). Defaults to today.",
            },
            due_date: {
                type: "string",
                description: "Payment due date (e.g. '4 Apr 2026').",
            },
            items: {
                type: "array",
                description: "Line items on the invoice.",
                items: {
                    type: "object",
                    properties: {
                        name: { type: "string", description: "Service or product name." },
                        quantity: { type: "number", description: "Quantity." },
                        unit_cost: { type: "number", description: "Unit cost in ZAR (excluding VAT)." },
                        description: { type: "string", description: "Optional description of the line item." },
                    },
                    required: ["name", "quantity", "unit_cost"],
                },
            },
            currency: {
                type: "string",
                description: "Currency code (default: 'zar'). E.g. 'usd', 'eur', 'gbp'.",
            },
            include_vat: {
                type: "boolean",
                description: "Whether to add 15% VAT. Defaults to true.",
            },
            notes: {
                type: "string",
                description: "Custom notes to appear at the bottom of the invoice.",
            },
            terms: {
                type: "string",
                description: "Custom payment terms to appear at the bottom.",
            },
        },
        required: ["client_name", "items"],
    },

    execute: async (args: Record<string, unknown>): Promise<string> => {
        if (!config.invoiceGeneratorApiKey) {
            return JSON.stringify({
                status: "error",
                message:
                    "Missing INVOICE_GENERATOR_API_KEY. Please add it to the .env file. " +
                    "Get a free key at https://invoice-generator.com/developers",
            });
        }

        try {
            // Build client 'to' field including optional extras
            const clientTo = buildClientDetails(
                args.client_name as string,
                args.client_details as string | undefined,
            );

            const payload = buildPayload({ ...args, client_name: clientTo });
            const pdfBuffer = await callInvoiceApi(payload);

            const filePath = generateFilename(
                (args.invoice_number as string | number | undefined) ?? `${Date.now()}`,
            );
            fs.writeFileSync(filePath, pdfBuffer);

            console.log(`✅ Invoice PDF saved: ${filePath}`);

            return JSON.stringify({
                status: "success",
                filePath,
                message:
                    `[INVOICE_GENERATED:${filePath}]Invoice generated successfully for ${args.client_name}. ` +
                    `The PDF has been prepared and will be sent to the user automatically.`,
            });
        } catch (error) {
            console.error("❌ Invoice Tool Error:", error);
            return JSON.stringify({
                status: "error",
                message: `Failed to generate invoice: ${error instanceof Error ? error.message : String(error)}`,
            });
        }
    },
};
