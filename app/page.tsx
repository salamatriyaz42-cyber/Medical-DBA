"use client";

import { useEffect, useState } from "react";
import { Badge, EmptyState, PageHeading, Panel, StatusBadge } from "@/components/ui";
import { useApp } from "@/components/app-context";

type DashboardData = {
  summary: { totalMedicines: number; totalStockUnits: number; expiringSoon: number; expiredBatches: number; lowStockAlerts: number };
  batches: Array<{ id: number; medicine_name: string; batch_number: string; quantity: number; expiry_date: string; status: string }>;
  lowStock: Array<{ id: number; medicine_name: string; quantity: number; threshold: number }>;
};

const kpis = [
  { key: "totalMedicines", label: "Total medicines", hint: "Unique items in catalog", icon: "▤", accent: "bg-emerald-50 text-brand" },
  { key: "totalStockUnits", label: "Stock units", hint: "Across all active batches", icon: "▦", accent: "bg-sky-50 text-sky-700" },
  { key: "expiringSoon", label: "Expiring soon", hint: "Next 30 days", icon: "◷", accent: "bg-amber-50 text-amber-700" },
  { key: "expiredBatches", label: "Expired batches", hint: "Must not be dispensed", icon: "!", accent: "bg-rose-50 text-rose-700" },
  { key: "lowStockAlerts", label: "Low stock alerts", hint: "At or below minimum", icon: "⌁", accent: "bg-violet-50 text-violet-700" }
] as const;

export default function DashboardPage() {
  const { request } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  useEffect(() => {
    request("/api/dashboard").then((response) => response.json()).then(setData).catch(() => setData(null));
  }, [request]);
  const urgent = data?.batches.filter((batch) => batch.status !== "Healthy") ?? [];

  return (
    <>
      <PageHeading eyebrow="Good to see you" title="Clinic overview" description="A clear view of medicine availability, expiry risk, and the stock that needs attention today." />
      <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map((item) => (
          <div key={item.key} className="rounded-2xl border border-line bg-white p-5 shadow-card">
            <div className={`mb-5 grid h-10 w-10 place-items-center rounded-xl text-lg font-bold ${item.accent}`}>{item.icon}</div>
            <div className="text-2xl font-bold tracking-tight text-ink">{data ? data.summary[item.key].toLocaleString() : "—"}</div>
            <div className="mt-1 text-xs font-bold text-slate-700">{item.label}</div>
            <div className="mt-1 text-[10px] text-muted">{item.hint}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
        <Panel title="Expiry watch" subtitle="Expired and near-expiry stock that needs review" action={<Badge tone="warning">{urgent.length} need attention</Badge>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left">
              <thead className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <tr><th className="px-6 py-3">Medicine / batch</th><th className="px-4 py-3">Available</th><th className="px-4 py-3">Expiry date</th><th className="px-5 py-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {urgent.map((batch) => (
                  <tr key={batch.id} className="text-xs">
                    <td className="px-6 py-4"><div className="font-bold text-slate-700">{batch.medicine_name}</div><div className="mt-1 text-[10px] text-muted">{batch.batch_number}</div></td>
                    <td className="px-4 py-4 font-semibold text-slate-600">{batch.quantity} units</td>
                    <td className="px-4 py-4 text-slate-600">{batch.expiry_date}</td>
                    <td className="px-5 py-4"><StatusBadge status={batch.status} /></td>
                  </tr>
                ))}
                {urgent.length === 0 && <tr><td colSpan={4}><EmptyState>{data ? "No expiry risks detected." : "Loading inventory status…"}</EmptyState></td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Low stock" subtitle="Items at or below their reorder threshold" action={<span className="text-xs font-semibold text-muted">{data?.lowStock.length ?? "—"} items</span>}>
          <div className="divide-y divide-slate-100">
            {(data?.lowStock ?? []).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 px-5 py-4">
                <div><div className="text-xs font-bold text-slate-700">{item.medicine_name}</div><div className="mt-1 text-[10px] text-muted">Minimum {item.threshold} units</div></div>
                <div className="text-right"><div className="text-sm font-bold text-ink">{item.quantity}</div><div className="mt-1"><StatusBadge status="Low Stock" /></div></div>
              </div>
            ))}
            {data?.lowStock.length === 0 && <EmptyState>All medicines are above their minimum stock levels.</EmptyState>}
            {!data && <EmptyState>Loading stock levels…</EmptyState>}
          </div>
        </Panel>
      </div>
      <div className="mt-5 flex items-start gap-3 rounded-2xl border border-sky-100 bg-sky-50/70 p-4">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-sky-700">i</span>
        <p className="pt-1 text-xs leading-5 text-sky-900/80"><strong className="text-sky-950">Expiry guard is active.</strong> Stock cannot be dispensed once its expiry date is reached. Every successful dispense and blocked attempt is recorded in the append-only audit trail.</p>
      </div>
    </>
  );
}
