"use client";

import Link from "next/link";
import { Totals } from "@/components/Totals";
import { todayIso } from "@/lib/domain/dates";
import { sectionAccountId } from "@/lib/domain/accounts";
import { computeTotals } from "@/lib/domain/totals";
import { formatCents } from "@/lib/format";
import { PERSONAL, transactionsHref } from "@/lib/transactions-url";
import { useData } from "@/lib/use-data";

export default function PropertiesPage() {
  const year = todayIso().slice(0, 4);
  const { data, error } = useData(async (repo) => {
    const [properties, transactions, categories, assets] = await Promise.all([
      repo.listProperties(),
      repo.listTransactions({ from: `${year}-01-01`, to: `${year}-12-31` }),
      repo.listCategories(),
      repo.listAssets(),
    ]);
    const totalsOf = (id: string | null) =>
      computeTotals(
        transactions.filter((t) => t.propertyId === id),
        categories,
      );
    const accountOf = (id: string | null) => assets.find((a) => a.id === sectionAccountId(id, properties, assets))?.name;
    return {
      sections: properties.map((p) => ({ property: p, totals: totalsOf(p.id), account: accountOf(p.id) })),
      personal: totalsOf(null),
      personalAccount: accountOf(null),
    };
  });

  const action =
    "rounded-lg border border-slate-200 px-2 py-2 text-center text-sm font-medium text-emerald-700 active:bg-slate-50";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Secciones</h1>
      <p className="text-sm text-slate-600">
        Cada piso, la oficina o lo que quieras seguir por separado, con sus propios totales.
      </p>
      <Link
        href="/pisos/nuevo"
        aria-label="Nueva sección"
        className="fixed right-4 bottom-20 z-10 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-3xl text-white shadow-lg"
      >
        +
      </Link>
      {error && <p className="text-rose-700">Error: {error}</p>}
      {data?.sections.length === 0 && <p className="text-center text-slate-500">No hay secciones. Pulsa + para añadir una.</p>}
      {data?.sections.map(({ property: p, totals, account }) => (
        <section key={p.id} className={`space-y-3 rounded-xl bg-white p-4 shadow-sm ${p.active ? "" : "opacity-70"}`}>
          <div>
            <h2 className="font-semibold">
              {p.name}
              {!p.active && (
                <span className="font-normal text-slate-500"> ({p.kind === "general" ? "inactiva" : "inactivo"})</span>
              )}
            </h2>
            {p.address && <p className="text-sm text-slate-500">{p.address}</p>}
            {p.kind === "inmueble" && (
              <p className="text-xs text-slate-500">
                Compra: {p.purchaseDate} · {formatCents(p.acquisitionPrice + p.purchaseCosts)} con gastos
              </p>
            )}
            {account && <p className="text-xs text-slate-500">Cuenta: {account}</p>}
          </div>
          <p className="text-xs font-medium text-slate-500">Año {year}</p>
          <Totals totals={totals} />
          <div className={`grid gap-2 ${p.kind === "inmueble" ? "grid-cols-3" : "grid-cols-2"}`}>
            <Link href={transactionsHref({ anio: year, piso: p.id })} className={action}>
              Movimientos
            </Link>
            {p.kind === "inmueble" && (
              <Link href={`/renta?piso=${encodeURIComponent(p.id)}&anio=${year}`} className={action}>
                Renta
              </Link>
            )}
            <Link href={`/pisos/editar?id=${encodeURIComponent(p.id)}`} className={action}>
              Editar
            </Link>
          </div>
        </section>
      ))}
      {data && (
        <section className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
          <div>
            <h2 className="font-semibold">Personal</h2>
            <p className="text-sm text-slate-500">Lo que no pertenece a ninguna otra sección.</p>
            {data.personalAccount && <p className="text-xs text-slate-500">Cuenta: {data.personalAccount}</p>}
          </div>
          <p className="text-xs font-medium text-slate-500">Año {year}</p>
          <Totals totals={data.personal} />
          <div className="grid grid-cols-2 gap-2">
            <Link href={transactionsHref({ anio: year, piso: PERSONAL })} className={action}>
              Movimientos
            </Link>
            <Link href="/pisos/personal" className={action}>
              Editar cuenta
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
