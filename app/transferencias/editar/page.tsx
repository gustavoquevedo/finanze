"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink";
import { TransferForm } from "@/components/TransferForm";
import { getRepository } from "@/lib/data";
import { cashAccounts } from "@/lib/domain/accounts";
import { centsToInput } from "@/lib/domain/money";
import { useData } from "@/lib/use-data";

export default function EditTransferPage() {
  return (
    <Suspense>
      <EditTransfer />
    </Suspense>
  );
}

function EditTransfer() {
  const router = useRouter();
  const id = useSearchParams().get("id") ?? "";
  const { data, error } = useData(
    async (repo) => {
      const [transfers, assets] = await Promise.all([repo.listTransfers(), repo.listAssets()]);
      return { transfer: transfers.find((t) => t.id === id) ?? null, accounts: cashAccounts(assets) };
    },
    [id],
  );
  const t = data?.transfer;
  return (
    <div className="space-y-4">
      <BackLink fallback="/transferencias" />
      <h1 className="text-2xl font-bold">Editar transferencia</h1>
      {error && <p className="text-rose-700">Error: {error}</p>}
      {data && !t && <p className="text-slate-500">Esta transferencia no existe o se ha eliminado.</p>}
      {data && t && (
        <TransferForm
          key={t.id}
          initial={{ date: t.date, amount: centsToInput(t.amount), fromAccountId: t.fromAccountId, toAccountId: t.toAccountId, concept: t.concept }}
          accounts={data.accounts}
          submitLabel="Guardar cambios"
          onSubmit={async (value) => {
            await getRepository().updateTransfer(t.id, value);
            router.back();
          }}
          onDelete={async () => {
            await getRepository().deleteTransfer(t.id);
            router.back();
          }}
        />
      )}
    </div>
  );
}
