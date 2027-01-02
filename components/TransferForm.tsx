"use client";

import { useState } from "react";
import { validateTransferForm, type TransferFormErrors, type TransferFormValues } from "@/lib/domain/accounts";
import type { Asset, Transfer } from "@/lib/domain/types";
import { AccountSelect } from "./AccountSelect";
import { inputClass, labelClass } from "./form-styles";
import { MoneyInput } from "./MoneyInput";
import { FieldError } from "./TransactionForm";

interface Props {
  initial: TransferFormValues;
  accounts: Asset[];
  submitLabel: string;
  onSubmit: (value: Omit<Transfer, "id">) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export function TransferForm({ initial, accounts, submitLabel, onSubmit, onDelete }: Props) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<TransferFormErrors>({});
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const set = (key: keyof TransferFormValues, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setSaveError(null);
    try {
      await action();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const result = validateTransferForm(values);
    if (!result.ok) return setErrors(result.errors);
    void run(() => onSubmit(result.value));
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <AccountSelect id="tr-from" label="Desde" accounts={accounts} value={values.fromAccountId} onChange={(v) => set("fromAccountId", v)} emptyLabel="Elige una cuenta" />
        <FieldError message={errors.fromAccountId} />
      </div>
      <div>
        <AccountSelect id="tr-to" label="Hacia" accounts={accounts} value={values.toAccountId} onChange={(v) => set("toAccountId", v)} emptyLabel="Elige una cuenta" />
        <FieldError message={errors.toAccountId} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="tr-amount" className={labelClass}>Importe (€)</label>
          <MoneyInput id="tr-amount" value={values.amount} onChange={(v) => set("amount", v)} invalid={!!errors.amount} />
          <FieldError message={errors.amount} />
        </div>
        <div>
          <label htmlFor="tr-date" className={labelClass}>Fecha</label>
          <input id="tr-date" type="date" className={inputClass} value={values.date} onChange={(e) => set("date", e.target.value)} aria-invalid={!!errors.date} />
          <FieldError message={errors.date} />
        </div>
      </div>
      <div>
        <label htmlFor="tr-concept" className={labelClass}>Concepto</label>
        <input id="tr-concept" className={inputClass} placeholder="Opcional" value={values.concept} onChange={(e) => set("concept", e.target.value)} />
      </div>
      {saveError && <p className="text-sm text-rose-700">No se pudo guardar: {saveError}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-lg bg-emerald-700 px-4 py-3 font-medium text-white disabled:opacity-50">
        {submitLabel}
      </button>
      {onDelete && (
        <button
          type="button"
          onClick={() => window.confirm("¿Eliminar esta transferencia?") && void run(onDelete)}
          disabled={busy}
          className="w-full rounded-lg border border-rose-300 px-4 py-3 font-medium text-rose-700 disabled:opacity-50"
        >
          Eliminar
        </button>
      )}
    </form>
  );
}
