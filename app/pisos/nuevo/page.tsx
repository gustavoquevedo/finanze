"use client";

import { useRouter } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { PropertyForm } from "@/components/PropertyForm";
import { cashAccounts } from "@/lib/domain/accounts";
import { getRepository } from "@/lib/data";
import { useData } from "@/lib/use-data";

export default function NewPropertyPage() {
  const router = useRouter();
  const { data: accounts, error } = useData(async (repo) => cashAccounts(await repo.listAssets()));
  return (
    <div className="space-y-4">
      <BackLink fallback="/pisos" />
      <h1 className="text-2xl font-bold">Nueva sección</h1>
      {error && <p className="text-rose-700">Error: {error}</p>}
      {accounts && <PropertyForm
        accounts={accounts}
        initial={{
          kind: "general", name: "", address: "", purchaseDate: "", acquisitionPrice: "", purchaseCosts: "",
          cadastralValue: "", constructionPercentage: "", accountId: "", active: true,
        }}
        chooseKind
        submitLabel="Crear sección"
        onSubmit={async (value) => {
          await getRepository().createProperty(value);
          router.back();
        }}
      />}
    </div>
  );
}
