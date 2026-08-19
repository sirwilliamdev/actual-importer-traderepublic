import { test } from "node:test";
import assert from "node:assert/strict";
import { KEY_VERSION, buildKey, migrateKey } from "../src/keys.ts";

test("a key is version, timestamp, type and a two-decimal amount", () => {
  assert.equal(
    buildKey({ timestamp: "2026-08-01T04:08:02", type: "Interest", amountCents: 2022 }),
    "tr2|2026-08-01T04:08:02|Interest|20.22"
  );
});

test("repeated events are numbered from the second one", () => {
  const parts = { timestamp: "2026-04-02T14:06:21", type: "Buy", amountCents: -50 } as const;
  assert.equal(buildKey(parts), "tr2|2026-04-02T14:06:21|Buy|-0.50");
  assert.equal(buildKey(parts, 2), "tr2|2026-04-02T14:06:21|Buy|-0.50|#2");
});

// Every case below is a real v1 key taken from the budget before the migration.
const MIGRATIONS: [string, string][] = [
  // The note goes: TradeRepublic rewords it and dedup broke when it did.
  [
    "tr|2026-07-31T11:53:48|Removal|-115.99|Card Payment - WALA GIRONA UNIPREUS",
    "tr2|2026-07-31T11:53:48|Removal|-115.99",
  ],
  ["tr|2026-08-01T04:08:02|Interest|20.22|Zinsen", "tr2|2026-08-01T04:08:02|Interest|20.22"],
  // Single-decimal values, the other half of the problem.
  ["tr|2026-03-03T19:27:24|Deposit|500.0|GUILLEM CASASSAS SALA", "tr2|2026-03-03T19:27:24|Deposit|500.00"],
  ["tr|2026-03-16T14:52:08|Buy|-50.0|Core MSCI World USD (Acc)", "tr2|2026-03-16T14:52:08|Buy|-50.00"],
  ["tr|2026-04-09T13:51:58|Buy|-0.1|Core MSCI World USD (Acc)", "tr2|2026-04-09T13:51:58|Buy|-0.10"],
  ["tr|2026-04-01T08:29:19|Interest|15.7|Zinsen", "tr2|2026-04-01T08:29:19|Interest|15.70"],
  // Same timestamp, different type and sign: still two distinct keys.
  ["tr|2026-04-02T14:06:21|Buy|-0.5|Core MSCI World USD (Acc)", "tr2|2026-04-02T14:06:21|Buy|-0.50"],
  ["tr|2026-04-02T14:06:21|Deposit|0.5|Core MSCI World USD (Acc)", "tr2|2026-04-02T14:06:21|Deposit|0.50"],
];

for (const [before, after] of MIGRATIONS) {
  test(`migrates ${before}`, () => {
    assert.equal(migrateKey(before), after);
  });
}

test("a note containing a pipe does not shift the fields", () => {
  assert.equal(
    migrateKey("tr|2026-03-07T12:34:27|Removal|-16.0|Card Payment - Canva | Pro"),
    "tr2|2026-03-07T12:34:27|Removal|-16.00"
  );
});

test("dropping the note collapses two v1 keys onto one", () => {
  // Which is why migrate-ids renumbers occurrences instead of trusting the
  // suffix a v1 key came with.
  assert.equal(
    migrateKey("tr|2026-06-29T08:18:59|Removal|-130.0|Marta Muñoz Puig"),
    migrateKey("tr|2026-06-29T08:18:59|Removal|-130.0|MARTA MUNOZ PUIG")
  );
});

test("migrating is idempotent", () => {
  for (const [before] of MIGRATIONS) {
    const once = migrateKey(before);
    assert.equal(migrateKey(once), once);
  }
  assert.equal(migrateKey("tr2|2026-08-01T04:08:02|Interest|20.22|#2"), "tr2|2026-08-01T04:08:02|Interest|20.22|#2");
});

test("every migrated key is stamped with the current version", () => {
  for (const [before] of MIGRATIONS) {
    assert.ok(migrateKey(before).startsWith(`${KEY_VERSION}|`));
  }
});

test("a key that is not a v1 TradeRepublic key is rejected rather than guessed at", () => {
  assert.throws(() => migrateKey("05/03/2026|05/03/2026|Antiga casa bellsola|-3.9"));
  assert.throws(() => migrateKey("tr|2026-08-01T04:08:02|Interest|20.22"), /Not a v1/);
  assert.throws(() => migrateKey("nonsense"));
  assert.throws(() => migrateKey("tr|2026-08-01T04:08:02|Interest|Zinsen|note"), /Unrecognised amount/);
});
