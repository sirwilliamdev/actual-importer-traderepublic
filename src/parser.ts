import { readFileSync } from "fs";
import type { Transaction } from "actual-importer";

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

function parseCsvRow(line: string): CsvRow {
  const [date, type, value, note, isin, shares, fees, taxes] = line.split(";");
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
  const dataLines = lines.slice(1);

  const transactions: Transaction[] = [];

  for (const line of dataLines) {
    const row = parseCsvRow(line);
    if (!row.date || !row.type || !row.value) continue;

    // Parse date: extract YYYY-MM-DD from ISO timestamp
    const date = row.date.slice(0, 10);

    // Parse amount to integer cents
    const valueNum = parseFloat(row.value.replace(",", "."));
    const amount = Math.round(valueNum * 100);

    const payee = buildPayee(row);
    const notes = buildNotes(row);
    const importedId = `tr|${row.date}|${row.type}|${row.value}|${row.note}`;

    transactions.push({ date, payee, amount, importedId, notes });
  }

  return transactions;
}
