import { withOccurrence, splitOccurrence, formatKeyAmount, parseKeyAmount } from "actual-importer/keys";

// A TradeRepublic event is identified by its timestamp, its type and its value.
// The timestamp is second-precision, so that triple is effectively unique.
//
// v2 (`tr2`) drops the note and normalises the amount to two decimals. v1 held
// the raw note, which TradeRepublic rewords ("Card Payment - X" changing
// spelling, a transfer counterparty being renamed) — a reworded note broke
// dedup and re-imported the movement. Transactions imported under v1 were
// migrated in place; see the pipeline's `migrate-ids`.
export const KEY_VERSION = "tr2";

export interface TradeRepublicKeyParts {
  /** The event's ISO timestamp, exactly as exported. */
  timestamp: string;
  /** `Deposit`, `Removal`, `Interest`, `Buy`, `Sell`, `Dividend`, … */
  type: string;
  /** The event value in integer cents. */
  amountCents: number;
}

export function buildKey(parts: TradeRepublicKeyParts, occurrence = 1): string {
  const base = [KEY_VERSION, parts.timestamp, parts.type, formatKeyAmount(parts.amountCents)].join("|");
  return withOccurrence(base, occurrence);
}

/**
 * Translate a v1 key into its v2 form. Idempotent: a key that is already v2 is
 * returned untouched, so the migration can be re-run safely.
 *
 * v1 shape: `tr|<timestamp>|<type>|<raw value>|<note>` with the same optional
 * `|#N` suffix. The note is discarded, so two v1 keys that differed only by
 * their note collapse onto one v2 key — the caller has to renumber occurrences
 * after migrating, rather than trusting the suffix it started with.
 */
export function migrateKey(oldKey: string): string {
  if (oldKey.startsWith(`${KEY_VERSION}|`)) return oldKey;

  const { base, occurrence } = splitOccurrence(oldKey);
  const parts = base.split("|");
  if (parts.length < 5 || parts[0] !== "tr") {
    throw new Error(`Not a v1 TradeRepublic key: ${JSON.stringify(oldKey)}`);
  }
  return buildKey(
    { timestamp: parts[1], type: parts[2], amountCents: parseKeyAmount(parts[3]) },
    occurrence
  );
}
