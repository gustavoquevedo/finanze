import Link from "next/link";
import type { Ledger } from "@/lib/accounts-data";
import { estimateBalance, isLinked } from "@/lib/domain/accounts";
import { todayIso } from "@/lib/domain/dates";
import type { Asset } from "@/lib/domain/types";
import { formatCents, formatShortDate } from "@/lib/format";
import { transactionsHref } from "@/lib/transactions-url";
import { AccountEntries } from "./AccountEntries";

/** Estimated balance of a cash account today and what moved since the last recorded balance. */
export function AccountSummary({ account, ledger }: { account: Asset; ledger: Ledger }) {
  if (!isLinked(account, ledger)) {
    return (
      <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">
        Para estimar su saldo, elige esta cuenta en una sección o en Personal, desde{" "}
        <Link href="/pisos" className="font-medium underline">Secciones</Link>.
      </p>
    );
  }
  const sections = [...(account.personalDefault ? ["Personal"] : []), ...ledger.properties.filter((p) => p.accountId === account.id).map((p) => p.name)];
  const e = estimateBalance(account.id, ledger, todayIso());
  const action = "rounded-lg border border-slate-200 px-2 py-2 text-center text-sm font-medium text-emerald-700 active:bg-slate-50";
  return (
    <section className="space-y-3 rounded-xl bg-white p-4 text-sm shadow-sm">
      {sections.length > 0 && <p className="text-xs text-slate-500">Cuenta de: {sections.join(", ")}</p>}
      {e ? (
        <>
          <p className="flex items-baseline justify-between gap-2">
            <span className="text-slate-500">Saldo estimado hoy</span>
            <span className="text-lg font-semibold tabular-nums">{formatCents(e.estimate)}</span>
          </p>
          <dl className="grid grid-cols-3 gap-2">
            <div>
              <dt className="text-xs text-slate-500">Saldo {formatShortDate(e.base.date)}</dt>
              <dd className="tabular-nums">{formatCents(e.base.value)}</dd>
            </div>
            <div><dt className="text-xs text-slate-500">Entradas</dt><dd className="tabular-nums">+{formatCents(e.income)}</dd></div>
            <div><dt className="text-xs text-slate-500">Salidas</dt><dd className="tabular-nums">−{formatCents(e.outgoings)}</dd></div>
          </dl>
          {e.entries.length > 0 && (
            <details>
              <summary className="cursor-pointer py-1 text-slate-600">
                {e.entries.length === 1 ? "1 movimiento" : `${e.entries.length} movimientos`} desde entonces
              </summary>
              <AccountEntries accountId={account.id} entries={e.entries} ledger={ledger} links />
            </details>
          )}
        </>
      ) : (
        <p className="text-slate-500">Añade un saldo abajo para empezar a estimarlo.</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Link href={transactionsHref({ cuenta: account.id })} className={action}>Movimientos</Link>
        <Link href={`/transferencias/nueva?desde=${encodeURIComponent(account.id)}`} className={action}>Transferir</Link>
      </div>
    </section>
  );
}
