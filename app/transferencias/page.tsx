"use client";

import Link from "next/link";
import { cashAccounts } from "@/lib/domain/accounts";
import { formatCents, formatShortDate } from "@/lib/format";
import { useData } from "@/lib/use-data";

export default function TransfersPage() {
  const { data, error } = useData(async (repo) => {
    const [transfers, assets] = await Promise.all([repo.listTransfers(), repo.listAssets()]);
    return { transfers, accounts: cashAccounts(assets) };
  });
  const nameOf = (id: string) => data?.accounts.find((a) => a.id === id)?.name ?? "—";
  const enough = (data?.accounts.length ?? 0) >= 2;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Transferencias</h1>
      <p className="text-sm text-slate-600">
        Dinero que pasas de una cuenta tuya a otra. No es ingreso ni gasto: solo cambia el saldo estimado de las dos.
      </p>
      {error && <p className="text-rose-700">Error: {error}</p>}
      {enough && (
        <Link
          href="/transferencias/nueva"
          aria-label="Nueva transferencia"
          className="fixed right-4 bottom-20 z-10 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-3xl text-white shadow-lg"
        >
          +
        </Link>
      )}
      {data && !enough && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Necesitas al menos dos cuentas. Créalas como activos de tipo <b>Efectivo</b> en{" "}
          <Link href="/inversiones/activos" className="font-medium underline">Activos</Link>.
        </p>
      )}
      {enough && data?.transfers.length === 0 && <p className="text-center text-slate-500">No hay transferencias. Pulsa + para añadir una.</p>}
      {data && data.transfers.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm">
          {data.transfers.map((t) => (
            <li key={t.id}>
              <Link href={`/transferencias/editar?id=${encodeURIComponent(t.id)}`} className="flex items-center justify-between gap-3 px-4 py-3 active:bg-slate-50">
                <div className="min-w-0">
                  <p className="truncate font-medium">{nameOf(t.fromAccountId)} → {nameOf(t.toAccountId)}</p>
                  <p className="truncate text-xs text-slate-500">
                    {formatShortDate(t.date)} {t.date.slice(0, 4)}
                    {t.concept && ` · ${t.concept}`}
                  </p>
                </div>
                <span className="shrink-0 text-sm tabular-nums">{formatCents(t.amount)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
