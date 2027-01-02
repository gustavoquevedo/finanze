"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink";
import { TransferForm } from "@/components/TransferForm";
import { getRepository } from "@/lib/data";
import { cashAccounts } from "@/lib/domain/accounts";
import { todayIso } from "@/lib/domain/dates";
import { useData } from "@/lib/use-data";

export default function NewTransferPage() {
  return (
    <Suspense>
      <NewTransfer />
    </Suspense>
  );
}

function NewTransfer() {
  const router = useRouter();
  const from = useSearchParams().get("desde") ?? "";
  const { data: accounts, error } = useData(async (repo) => cashAccounts(await repo.listAssets()));
  return (
    <div className="space-y-4">
      <BackLink fallback="/transferencias" />
      <h1 className="text-2xl font-bold">Nueva transferencia</h1>
      {error && <p className="text-rose-700">Error: {error}</p>}
      {accounts && accounts.length < 2 && <p className="text-slate-500">Necesitas al menos dos cuentas de efectivo.</p>}
      {accounts && accounts.length >= 2 && (
        <TransferForm
          initial={{
            date: todayIso(),
            amount: "",
            fromAccountId: accounts.some((a) => a.id === from) ? from : "",
            toAccountId: "",
            concept: "",
          }}
          accounts={accounts}
          submitLabel="Añadir transferencia"
          onSubmit={async (value) => {
            await getRepository().createTransfer(value);
            router.back();
          }}
        />
      )}
    </div>
  );
}
