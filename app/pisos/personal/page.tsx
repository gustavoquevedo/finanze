"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountSelect, RelinkOption } from "@/components/AccountSelect";
import { BackLink } from "@/components/BackLink";
import { getRepository } from "@/lib/data";
import { cashAccounts, existingToRelink, sectionAccountId } from "@/lib/domain/accounts";
import type { Asset, Transaction } from "@/lib/domain/types";
import { useData } from "@/lib/use-data";

export default function PersonalAccountPage() {
  const { data, error } = useData(async (repo) => {
    const [assets, transactions] = await Promise.all([repo.listAssets(), repo.listTransactions({ propertyId: null })]);
    return { accounts: cashAccounts(assets), transactions, current: sectionAccountId(null, [], assets) };
  });
  return (
    <div className="space-y-4">
      <BackLink fallback="/pisos" />
      <h1 className="text-2xl font-bold">Cuenta de Personal</h1>
      {error && <p className="text-rose-700">Error: {error}</p>}
      {data?.accounts.length === 0 && (
        <p className="text-slate-500">
          No hay cuentas. Créalas como activos de tipo Efectivo en{" "}
          <Link href="/inversiones/activos" className="font-medium text-emerald-700 underline">Activos</Link>.
        </p>
      )}
      {data && data.accounts.length > 0 && <PersonalForm {...data} />}
    </div>
  );
}

function PersonalForm({ accounts, transactions, current }: { accounts: Asset[]; transactions: Transaction[]; current: string | null }) {
  const router = useRouter();
  const [accountId, setAccountId] = useState(current ?? "");
  // On by default the first time Personal gets an account.
  const [relink, setRelink] = useState(current === null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = accountId ? existingToRelink(transactions, null, current, accountId).length : 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await getRepository().setSectionAccount(null, accountId || null, count > 0 && relink);
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <AccountSelect
        id="ps-account"
        accounts={accounts}
        value={accountId}
        onChange={setAccountId}
        emptyLabel="Sin cuenta"
        hint="Los movimientos personales nuevos usarán esta cuenta. Puedes cambiarla en cada uno."
      />
      <RelinkOption count={count} checked={relink} onChange={setRelink} />
      {error && <p className="text-sm text-rose-700">No se pudo guardar: {error}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-lg bg-emerald-700 px-4 py-3 font-medium text-white disabled:opacity-50">
        Guardar cambios
      </button>
    </form>
  );
}
