import type { Ledger } from "@/lib/accounts-data";
import { estimateBalance } from "@/lib/domain/accounts";
import { formatCents, formatShortDate } from "@/lib/format";
import { AccountEntries } from "./AccountEntries";

/**
 * Expected balance of an account at a date against the real one (`value`, or `null` while it isn't
 * written). Nothing is shown for accounts without movements since the previous balance.
 */
export function Reconciliation({ accountId, ledger, date, value }: { accountId: string; ledger: Ledger; date: string; value: number | null }) {
  const e = estimateBalance(accountId, ledger, date, true);
  if (!e || e.entries.length === 0) return null;
  const difference = value === null ? null : value - e.estimate;
  return (
    <div className="space-y-1 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
      <p className="flex justify-between gap-2">
        <span>Saldo estimado</span>
        <span className="font-medium tabular-nums">{formatCents(e.estimate)}</span>
      </p>
      {difference !== null && (
        <p className={difference === 0 ? "text-emerald-800" : "text-amber-800"}>
          {difference === 0
            ? "Cuadra con lo apuntado."
            : difference < 0
              ? `Sin explicar: −${formatCents(-difference)}. Han salido sin apuntar (gastos, aportaciones a fondos…).`
              : `Sin explicar: +${formatCents(difference)}. Han entrado sin apuntar.`}
        </p>
      )}
      <details>
        <summary className="cursor-pointer py-1 text-xs text-slate-600">
          {e.entries.length === 1 ? "1 movimiento" : `${e.entries.length} movimientos`} desde el saldo del {formatShortDate(e.base.date)}{" "}
          {e.base.date.slice(0, 4)}: +{formatCents(e.income)} −{formatCents(e.outgoings)}
        </summary>
        <AccountEntries accountId={accountId} entries={e.entries} ledger={ledger} />
      </details>
    </div>
  );
}
