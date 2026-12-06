"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app-context";
import { Alert, Badge, Button, EmptyState, Field, inputClass, PageHeading, Panel, StatusBadge } from "@/components/ui";

type Batch = { id: number; batch_number: string; quantity: number; unit_price: number; expiry_date: string; status: string };
type Medicine = {
  id: number;
  name: string;
  generic_name: string | null;
  category: string | null;
  min_stock_threshold: number;
  total_quantity: number;
  batches: Batch[];
};

export default function InventoryPage() {
  const { request, user } = useApp();
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [modal, setModal] = useState<"medicine" | "batch" | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const loadInventory = useCallback(async () => {
    const response = await request("/api/inventory");
    const data = await response.json();
    setMedicines(data.medicines ?? []);
  }, [request]);
  useEffect(() => { loadInventory().catch(() => setError("Could not load inventory.")); }, [loadInventory]);

  const visible = useMemo(() => medicines.filter((medicine) => {
    const matchesText = `${medicine.name} ${medicine.generic_name ?? ""} ${medicine.category ?? ""} ${medicine.batches.map((batch) => batch.batch_number).join(" ")}`
      .toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "All statuses" ||
      (statusFilter === "Low Stock" && medicine.total_quantity <= medicine.min_stock_threshold) ||
      medicine.batches.some((batch) => batch.status === statusFilter);
    return matchesText && matchesStatus;
  }), [medicines, search, statusFilter]);

  async function submitMedicine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await request("/api/medicines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          generic_name: form.get("generic_name"),
          category: form.get("category"),
          min_stock_threshold: Number(form.get("threshold"))
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not add medicine.");
      setModal(null); setSuccess("Medicine added to the catalog."); await loadInventory();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add medicine.");
    } finally { setBusy(false); }
  }

  async function submitBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await request("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicine_id: Number(form.get("medicine_id")),
          batch_number: form.get("batch_number"),
          quantity: Number(form.get("quantity")),
          unit_price: Number(form.get("unit_price")),
          expiry_date: form.get("expiry_date")
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not add batch.");
      setModal(null); setSuccess("Stock batch added."); await loadInventory();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add batch.");
    } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeading eyebrow="Catalog & stock" title="Inventory & batches" description="Search the medicine catalog, review batch quantities, and monitor batch expiry status." action={
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { setError(""); setModal("medicine"); }} disabled={user.role !== "ADMIN"}>＋ Add medicine</Button>
          <Button onClick={() => { setError(""); setModal("batch"); }} disabled={user.role !== "ADMIN"} className="bg-white text-brand ring-1 ring-emerald-200 hover:bg-emerald-50">＋ Add stock batch</Button>
        </div>
      } />
      {user.role !== "ADMIN" && <div className="mb-5"><Alert tone="info">Staff access is read-only here. Adding medicines and batches requires Admin permissions.</Alert></div>}
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {success && <div className="mb-4"><Alert tone="success">{success}</Alert></div>}

      <Panel title="Medicine catalog" subtitle={`${medicines.length} medicines · ${medicines.reduce((count, item) => count + item.batches.length, 0)} batches`}>
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/50 p-4 sm:flex-row">
          <label className="relative flex-1">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">⌕</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search medicines, categories, or batch number" className={`${inputClass} pl-9`} />
          </label>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={`${inputClass} sm:w-48`}>
            {["All statuses", "Healthy", "Expiring Soon", "Expired", "Low Stock"].map((status) => <option key={status}>{status}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead className="bg-white text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <tr><th className="px-6 py-3">Medicine</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Batch / expiry</th><th className="px-4 py-3">Quantity</th><th className="px-4 py-3">Unit price</th><th className="px-5 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.flatMap((medicine) => (medicine.batches.length ? medicine.batches : [null]).map((batch, index) => (
                <tr key={`${medicine.id}-${batch?.id ?? "empty"}`} className="text-xs">
                  <td className="px-6 py-4">
                    {index === 0 ? <><div className="font-bold text-slate-700">{medicine.name}</div><div className="mt-1 text-[10px] text-muted">{medicine.generic_name ?? "Generic not specified"} · min {medicine.min_stock_threshold}</div></> : <span className="text-slate-300">↳ same medicine</span>}
                  </td>
                  <td className="px-4 py-4 text-slate-600">{index === 0 ? medicine.category ?? "—" : ""}</td>
                  <td className="px-4 py-4">{batch ? <><div className="font-semibold text-slate-700">{batch.batch_number}</div><div className="mt-1 text-[10px] text-muted">Exp. {batch.expiry_date}</div></> : <span className="text-slate-400">No batches</span>}</td>
                  <td className="px-4 py-4 font-semibold text-slate-700">{batch ? batch.quantity : "—"}{batch ? <span className="ml-1 font-normal text-muted">units</span> : ""}</td>
                  <td className="px-4 py-4 text-slate-600">{batch ? `$${batch.unit_price.toFixed(2)}` : "—"}</td>
                  <td className="px-5 py-4">{batch ? <StatusBadge status={batch.status} /> : medicine.total_quantity <= medicine.min_stock_threshold ? <StatusBadge status="Low Stock" /> : <Badge tone="neutral">No batch</Badge>}</td>
                </tr>
              )))}
              {visible.length === 0 && <tr><td colSpan={6}><EmptyState>No medicines match those filters.</EmptyState></td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      {modal && (
        <div className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="modal-heading" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div><h3 id="modal-heading" className="text-lg font-bold text-ink">{modal === "medicine" ? "Add a medicine" : "Add a stock batch"}</h3><p className="mt-1 text-xs text-muted">Changes are saved to the local SQLite database.</p></div>
              <button onClick={() => setModal(null)} className="rounded-lg px-2 py-1 text-xl text-slate-400 hover:bg-slate-100" aria-label="Close dialog">×</button>
            </div>
            <form onSubmit={modal === "medicine" ? submitMedicine : submitBatch} className="space-y-4">
              {modal === "medicine" ? <>
                <Field label="Medicine name"><input name="name" required maxLength={120} className={inputClass} placeholder="e.g. Ibuprofen 200mg" /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Generic name"><input name="generic_name" className={inputClass} placeholder="Optional" /></Field>
                  <Field label="Category"><input name="category" className={inputClass} placeholder="e.g. Pain relief" /></Field>
                </div>
                <Field label="Low stock threshold"><input name="threshold" type="number" min="0" step="1" defaultValue="10" required className={inputClass} /></Field>
              </> : <>
                <Field label="Medicine"><select name="medicine_id" required className={inputClass} defaultValue=""><option value="" disabled>Select medicine</option>{medicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.name}</option>)}</select></Field>
                <Field label="Batch number"><input name="batch_number" required className={inputClass} placeholder="e.g. IBP-2601" /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Initial quantity"><input name="quantity" type="number" min="0" step="1" required className={inputClass} placeholder="0" /></Field>
                  <Field label="Unit price ($)"><input name="unit_price" type="number" min="0.01" step="0.01" required className={inputClass} placeholder="0.25" /></Field>
                </div>
                <Field label="Expiry date"><input name="expiry_date" type="date" required className={inputClass} /></Field>
              </>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModal(null)} className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100">Cancel</button>
                <Button type="submit" disabled={busy}>{busy ? "Saving…" : modal === "medicine" ? "Save medicine" : "Save batch"}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
