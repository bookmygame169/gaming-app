import { formatDate } from "../format";
import { isMinutesCoupon } from "../hooks/useCouponRows";
import type { CouponRow } from "../types";
import { tdCls, thCls } from "./AdminTableHelpers";
import { Pill } from "./FormHelpers";

function discountText(coupon: CouponRow): string {
  if (isMinutesCoupon(coupon)) return `${coupon.bonus_minutes} mins FREE`;
  const discount = coupon.discount_type === 'percentage' ? `${coupon.discount_value}% OFF` : `₹${coupon.discount_value} OFF`;
  return coupon.bonus_minutes > 0 ? `${discount} + ${coupon.bonus_minutes} mins` : discount;
}

function StatusPill({ coupon }: { coupon: CouponRow }) {
  if (coupon.valid_until && new Date(coupon.valid_until) < new Date()) return <Pill color="red">Expired</Pill>;
  return coupon.is_active ? <Pill color="green">Active</Pill> : <Pill color="grey">Inactive</Pill>;
}

const actionCls = "px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors";

/** Coupons and their buttons. Give `cafeName` when the list holds more than one café's. */
export function CouponTable({ coupons, loading, emptyText, cafeName, onEdit, onToggle, onRemove }: {
  coupons: CouponRow[];
  loading: boolean;
  emptyText: string;
  cafeName?: (cafeId: string) => string;
  onEdit?: (coupon: CouponRow) => void;
  onToggle: (coupon: CouponRow) => void;
  onRemove: (coupon: CouponRow) => void;
}) {
  if (loading || coupons.length === 0) {
    return <div className="py-10 text-center text-sm text-slate-500">{loading ? 'Loading coupons…' : emptyText}</div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-white/[0.04] border-b border-white/[0.08]">
          <tr>
            <th className={thCls}>Code</th>
            {cafeName && <th className={thCls}>Café</th>}
            <th className={thCls}>Discount</th>
            <th className={thCls}>Usage</th>
            <th className={thCls}>Valid Until</th>
            <th className={thCls}>Status</th>
            <th className={`${thCls} text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {coupons.map(coupon => (
            <tr key={coupon.id} className="hover:bg-white/[0.03] transition-colors">
              <td className="px-4 py-3.5 font-mono text-sm font-semibold text-white">{coupon.code}</td>
              {cafeName && <td className={tdCls}>{cafeName(coupon.cafe_id)}</td>}
              <td className={tdCls}>
                <Pill color={coupon.discount_type === 'percentage' ? 'green' : 'blue'}>{discountText(coupon)}</Pill>
              </td>
              <td className={tdCls}>{coupon.uses_count} / {coupon.max_uses || '∞'}</td>
              <td className={tdCls}>{coupon.valid_until ? formatDate(coupon.valid_until) : 'No expiry'}</td>
              <td className={tdCls}><StatusPill coupon={coupon} /></td>
              <td className="px-4 py-3.5">
                <div className="flex items-center justify-end gap-1.5">
                  {onEdit && <button onClick={() => onEdit(coupon)} className={`${actionCls} bg-blue-500/15 text-blue-400 hover:bg-blue-500/25`}>Edit</button>}
                  <button onClick={() => onToggle(coupon)} className={`${actionCls} ${coupon.is_active ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25' : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'}`}>
                    {coupon.is_active ? 'Pause' : 'Resume'}
                  </button>
                  <button onClick={() => onRemove(coupon)} className={`${actionCls} bg-red-500/10 text-red-400 hover:bg-red-500/20`}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
