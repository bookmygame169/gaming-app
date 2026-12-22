import type { CouponForm } from "../hooks/useCouponRows";
import { Field, inputCls } from "./FormHelpers";

const VALUE_HINT: Record<string, string> = { percentage: '20', flat: '100', bonus_minutes: '30' };

/** The boxes for a new coupon. */
export function CouponFields({ form, setForm }: {
  form: CouponForm;
  setForm: (update: (form: CouponForm) => CouponForm) => void;
}) {
  const set = (changes: Partial<CouponForm>) => setForm((current) => ({ ...current, ...changes }));

  return (
    <>
      <Field label="Coupon Code">
        <input type="text" placeholder="SAVE20" value={form.code} onChange={e => set({ code: e.target.value.toUpperCase() })} className={`${inputCls} font-mono`} />
      </Field>
      <Field label="Discount Type">
        <select value={form.discount_type} onChange={e => set({ discount_type: e.target.value })} className={inputCls}>
          <option value="percentage">Percentage %</option>
          <option value="flat">Fixed ₹</option>
          <option value="bonus_minutes">Bonus Minutes</option>
        </select>
      </Field>
      <Field label={form.discount_type === 'bonus_minutes' ? 'Free Minutes' : 'Discount Value'}>
        <input type="number" placeholder={VALUE_HINT[form.discount_type]} value={form.discount_value} onChange={e => set({ discount_value: e.target.value })} className={inputCls} />
      </Field>
      {form.discount_type !== 'bonus_minutes' && (
        <Field label="Extra Bonus Minutes">
          <input type="number" placeholder="0" value={form.bonus_minutes} onChange={e => set({ bonus_minutes: e.target.value })} className={inputCls} />
        </Field>
      )}
      <Field label="Max Uses (blank = ∞)">
        <input type="number" placeholder="∞" value={form.max_uses} onChange={e => set({ max_uses: e.target.value })} className={inputCls} />
      </Field>
      <Field label="Valid Until (optional)">
        <input type="date" value={form.valid_until} onChange={e => set({ valid_until: e.target.value })} className={inputCls} />
      </Field>
    </>
  );
}
