"use client";

import { useRouter } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { PropertyForm } from "@/components/PropertyForm";
import { getRepository } from "@/lib/data";

export default function NewPropertyPage() {
  const router = useRouter();
  return (
    <div className="space-y-4">
      <BackLink fallback="/pisos" />
      <h1 className="text-2xl font-bold">Nueva sección</h1>
      <PropertyForm
        initial={{
          kind: "general", name: "", address: "", purchaseDate: "", acquisitionPrice: "", purchaseCosts: "",
          cadastralValue: "", constructionPercentage: "", active: true,
        }}
        chooseKind
        submitLabel="Crear sección"
        onSubmit={async (value) => {
          await getRepository().createProperty(value);
          router.back();
        }}
      />
    </div>
  );
}
