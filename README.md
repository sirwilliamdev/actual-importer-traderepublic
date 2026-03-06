# actual-importer-traderepublic

CLI tool to import transactions from a TradeRepublic CSV export into [Actual Budget](https://actualbudget.org/) via the [actual-importer](https://github.com/sirwilliamdev/actual-importer) core.

## Features

- Parses the `.csv` file exported from TradeRepublic's transaction history
- Imports all transaction types: Deposit, Removal, Interest, Buy, Sell, Dividend
- Extracts merchant names from card payments (e.g. "Card Payment - Amazon" becomes payee "Amazon")
- Includes ISIN, shares, fees, and taxes info in transaction notes for investment operations
- Deduplicates: safe to run multiple times on the same file
- Supports account lookup by name or UUID

## Requirements

- Node.js >= 20
- A running Actual Budget server
- The [actual-importer](https://github.com/sirwilliamdev/actual-importer) core package cloned as a sibling directory

## Setup

```bash
# Clone both repos as siblings
git clone git@github.com:sirwilliamdev/actual-importer.git
git clone git@github.com:sirwilliamdev/actual-importer-traderepublic.git

# Install core first, then this project
cd actual-importer && npm install
cd ../actual-importer-traderepublic && npm install

cp config.example.json config.json
# Edit config.json with your server details
```

**`config.json`:**
```json
{
  "serverURL": "https://your-server:5006",
  "password": "your-password",
  "budgetId": "your-sync-id",
  "defaultAccountId": "Account Name or UUID"
}
```

> `budgetId` is the sync/group ID shown in Actual Budget's server settings, not the local file name.

## Usage

### 1. Export CSV from TradeRepublic

In the TradeRepublic app or web, go to your account activity and export transactions as CSV.

### 2. Run the importer

```bash
npx tsx src/index.ts --file ~/Downloads/account_transactions.csv
# or override the account:
npx tsx src/index.ts --file ~/Downloads/account_transactions.csv --account-id "Other Account"
```

## CSV format

Semicolon-separated with headers: `Date;Type;Value;Note;ISIN;Shares;Fees;Taxes;ISIN2;Shares2`

Transaction types handled: `Deposit`, `Removal`, `Interest`, `Buy`, `Sell`, `Dividend`.
