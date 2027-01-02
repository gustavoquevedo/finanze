import { sectionAccountId } from "@/lib/domain/accounts";
import type { Asset, Property } from "@/lib/domain/types";
import { inputClass, labelClass } from "./form-styles";

/** Choice of cash account. Not shown while there are none. */
export function AccountSelect({
  id,
  accounts,
  value,
  onChange,
  emptyLabel,
  label = "Cuenta",
  hint,
}: {
  id: string;
  accounts: Asset[];
  value: string;
  onChange: (accountId: string) => void;
  emptyLabel: string;
  label?: string;
  hint?: string;
}) {
  if (accounts.length === 0) return null;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <select id={id} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{emptyLabel}</option>
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

/** Empty option of a recurring: it follows its section. */
export function sectionAccountLabel(propertyId: string, properties: Property[], accounts: Asset[]): string {
  const id = sectionAccountId(propertyId || null, properties, accounts);
  return `La de la sección (${accounts.find((a) => a.id === id)?.name ?? "sin cuenta"})`;
}

/** Offers to move a section's existing movements to its new account. */
export function RelinkOption({ count, checked, onChange }: { count: number; checked: boolean; onChange: (v: boolean) => void }) {
  if (count === 0) return null;
  return (
    <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3">
      <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block font-medium">
          {count === 1 ? "Aplicar también al movimiento ya registrado" : `Aplicar también a los ${count} movimientos ya registrados`}
        </span>
        <span className="block text-sm text-slate-500">
          Los que no tienen cuenta o estaban en la anterior. Los que pusiste en otra cuenta no cambian.
        </span>
      </span>
    </label>
  );
}
