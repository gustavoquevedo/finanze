import type { Repository } from "@/lib/data";

/** What account balances are estimated from, and the names to show it. */
export async function loadLedger(repo: Repository) {
  const [assets, snapshots, transactions, transfers, categories, properties, recurrings] = await Promise.all([
    repo.listAssets(),
    repo.listAssetSnapshots(),
    repo.listTransactions(),
    repo.listTransfers(),
    repo.listCategories(),
    repo.listProperties(),
    repo.listRecurrings(),
  ]);
  return { assets, snapshots, transactions, transfers, categories, properties, recurrings };
}

export type Ledger = Awaited<ReturnType<typeof loadLedger>>;
