import { readFileSync } from "fs";
import type { Transaction } from "actual-importer";
import { withOccurrence } from "actual-importer/keys";
import { buildKey } from "./keys.js";

export { KEY_VERSION, buildKey, migrateKey, type TradeRepublicKeyParts } from "./keys.js";

interface CsvRow {
  date: string;
  type: string;
  value: string;
  note: string;
  isin: string;
  shares: string;
  fees: string;
  taxes: string;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char !== '"') {
        current += char;
      } else if (line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = false;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

function parseCsvRow(line: string, delimiter: string): CsvRow {
  const [date, type, value, note, isin, shares, fees, taxes] = splitCsvLine(line, delimiter);
  return {
    date: date ?? "",
    type: type ?? "",
    value: value ?? "",
    note: note ?? "",
    isin: isin ?? "",
    shares: shares ?? "",
    fees: fees ?? "",
    taxes: taxes ?? "",
  };
}

function buildPayee(row: CsvRow): string {
  switch (row.type) {
    case "Removal": {
      const match = row.note.match(/^Card Payment - (.+)$/);
      return match ? match[1] : row.note;
    }
    case "Deposit":
      return row.note;
    case "Interest":
      return "TradeRepublic Interest";
    case "Buy":
    case "Sell":
    case "Dividend":
      return row.note;
    default:
      return row.note;
  }
}

function buildNotes(row: CsvRow): string {
  const parts: string[] = [row.type];

  if (row.isin) {
    parts.push(`ISIN: ${row.isin}`);
  }
  if (row.shares) {
    parts.push(`Shares: ${row.shares}`);
  }
  if (row.fees && parseFloat(row.fees) !== 0) {
    parts.push(`Fees: ${row.fees}`);
  }
  if (row.taxes && parseFloat(row.taxes) !== 0) {
    parts.push(`Taxes: ${row.taxes}`);
  }

  return parts.join(" | ");
}

export function parseTradeRepublicFile(filePath: string): Transaction[] {
  let content = readFileSync(filePath, "utf-8");
  // Strip BOM if present
  content = content.replace(/^\uFEFF/, "");

  const lines = content.split(/\r?\n/).filter((line) => line.trim() !== "");

  // Skip header line
  if (lines.length === 0) return [];
  const header = lines[0];
  const delimiter = header.includes(";") ? ";" : ",";
  const dataLines = lines.slice(1);

  const transactions: Transaction[] = [];
  // Keep dedup keys distinct if TradeRepublic ever reports two events of the
  // same type and value at the same timestamp.
  const occurrences = new Map<string, number>();

  for (const line of dataLines) {
    const row = parseCsvRow(line, delimiter);
    if (!row.date || !row.type || !row.value) continue;

    // Parse date: extract YYYY-MM-DD from ISO timestamp
    const date = row.date.slice(0, 10);

    // Parse amount to integer cents
    const valueNum = parseFloat(row.value.replace(",", "."));
    const amount = Math.round(valueNum * 100);

    const payee = buildPayee(row);
    const notes = buildNotes(row);
    const baseId = buildKey({ timestamp: row.date, type: row.type, amountCents: amount });
    const occurrence = (occurrences.get(baseId) ?? 0) + 1;
    occurrences.set(baseId, occurrence);

    transactions.push({ date, payee, amount, importedId: withOccurrence(baseId, occurrence), notes });
  }

  return transactions;
}
