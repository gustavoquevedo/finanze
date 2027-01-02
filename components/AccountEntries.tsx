import Link from "next/link";
import type { Ledger } from "@/lib/accounts-data";
import type { AccountEntry } from "@/lib/domain/accounts";
import { formatCents, formatShortDate } from "@/lib/format";

/** Movements and transfers of an account. `links` opens each one. */
export function AccountEntries({ accountId, entries, ledger, links }: { accountId: string; entries: AccountEntry[]; ledger: Ledger; links?: boolean }) {
  const nameOf = (id: string) => ledger.assets.find((a) => a.id === id)?.name ?? "otra cuenta";
  const describe = (e: AccountEntry) => {
    if (e.kind === "movimiento") {
      const t = e.transaction;
      return {
        key: t.id,
        href: `/movimientos/editar?id=${encodeURIComponent(t.id)}`,
        text: t.concept || ledger.categories.find((c) => c.id === t.categoryId)?.name || "Movimiento",
      };
    }
    const t = e.transfer;
    const other = t.fromAccountId === accountId ? `A ${nameOf(t.toAccountId)}` : `De ${nameOf(t.fromAccountId)}`;
    return { key: t.id, href: `/transferencias/editar?id=${encodeURIComponent(t.id)}`, text: t.concept ? `${other} · ${t.concept}` : other };
  };
  return (
    <ul className="divide-y divide-slate-100">
      {entries.map((e) => {
        const { key, href, text } = describe(e);
        const row = (
          <>
            <span className="w-12 shrink-0 text-xs text-slate-500">{formatShortDate(e.date)}</span>
            <span className="min-w-0 flex-1 truncate">{text}</span>
            <span className={`shrink-0 tabular-nums ${e.delta < 0 ? "text-slate-700" : "text-emerald-700"}`}>
              {e.delta < 0 ? "−" : "+"}
              {formatCents(Math.abs(e.delta))}
            </span>
          </>
        );
        return (
          <li key={key} className="text-sm">
            {links ? (
              <Link href={href} className="flex items-center gap-2 py-2 active:bg-slate-50">{row}</Link>
            ) : (
              <span className="flex items-center gap-2 py-1.5">{row}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
