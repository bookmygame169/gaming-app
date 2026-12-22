import type { ReactNode } from "react";
import type { FormMessage } from "../types";

export const inputCls = "w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50";

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className ?? ''}`}>
      <span className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{label}</span>
      {children}
    </label>
  );
}

/** Green when it worked, red when it didn't, nothing before that. */
export function FormNotice({ message }: { message: FormMessage }) {
  if (!message) return null;
  const color = message.type === 'success'
    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
    : 'bg-red-500/10 border-red-500/30 text-red-400';
  return <div className={`px-3 py-2 rounded-xl text-xs border ${color}`}>{message.text}</div>;
}

const PILL_COLORS = {
  green: 'bg-emerald-500/15 text-emerald-400',
  red: 'bg-red-500/15 text-red-400',
  blue: 'bg-blue-500/15 text-blue-400',
  amber: 'bg-amber-500/15 text-amber-400',
  violet: 'bg-violet-500/15 text-violet-400',
  grey: 'bg-white/[0.06] text-slate-400',
};

export function Pill({ color, children }: { color: keyof typeof PILL_COLORS; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${PILL_COLORS[color]}`}>
      {children}
    </span>
  );
}
