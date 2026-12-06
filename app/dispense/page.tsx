"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app-context";
import { Alert, Badge, Button, Field, inputClass, PageHeading, Panel, StatusBadge } from "@/components/ui";

type Batch = { id: number; batch_number: string; quantity: number; expiry_date: string; status: string };
type Medicine = { id: number; name: string; batches: Batch[] };

export default function DispensePage() {
  const { request } = useApp();
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [medicineId, setMedicineId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [message, setMessage] = useState<{ text: string; success: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadInventory = useCallback(async () => {
    const response = await request("/api/inventory");
    const data = await response.json();
    setMedicines(data.medicines ?? []);
  }, [request]);
  useEffect(() => { loadInventory().catch(() => setMessage({ text: "Unable to load current inventory.", success: false })); }, [loadInventory]);

  const chosenMedicine = medicines.find((medicine) => String(medicine.id) === medicineId);
  const batches = chosenMedicine?.batches ?? [];
  const chosenBatch = useMemo(() => batches.find((batch) => String(batch.id) === batchId), [batches, batchId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await request("/api/dispense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batch_id: Number(batchId), quantity: Number(quantity) })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Dispense could not be completed.");
      setMessage({ text: `Dispense complete. ${result.remaining_quantity} units remain in this batch.`, success: true });
      await loadInventory();
    } catch (reason) {
      setMessage({ text: reason instanceof Error ? reason.message : "Dispense could not be completed.", success: false });
    } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeading eyebrow="Issue stock" title="Dispense medicine" description="Select a batch and quantity. The database checks expiry and available stock atomically before committing the issue." />
      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Panel title="New dispense" subtitle="Select an item to see all batches, including expired ones">
          <form onSubmit={submit} className="space-y-5 p-5 sm:p-7">
            {message && <Alert tone={message.success ? "success" : "danger"}>{message.text}</Alert>}
            <Field label="Medicine">
              <select required value={medicineId} onChange={(event) => { setMedicineId(event.target.value); setBatchId(""); setMessage(null); }} className={inputClass}>
                <option value="" disabled>Select a medicine</option>
                {medicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.name}</option>)}
              </select>
            </Field>
            <Field label="Stock batch">
              <select required value={batchId} onChange={(event) => { setBatchId(event.target.value); setMessage(null); }} disabled={!medicineId} className={inputClass}>
                <option value="" disabled>{medicineId ? "Select a batch" : "Choose a medicine first"}</option>
                {batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.batch_number} · exp {batch.expiry_date} · {batch.quantity} available{batch.status === "Expired" ? " · EXPIRED" : ""}</option>)}
              </select>
              <span className="mt-1.5 block text-[11px] text-muted">Expired batches remain selectable for a live validation demonstration.</span>
            </Field>
            {chosenBatch && (
              <div className={`flex items-center justify-between gap-4 rounded-xl border p-4 ${chosenBatch.status === "Expired" ? "border-rose-200 bg-rose-50" : chosenBatch.status === "Expiring Soon" ? "border-amber-200 bg-amber-50" : "border-slate-100 bg-slate-50"}`}>
                <div><div className="text-xs font-bold text-ink">Batch {chosenBatch.batch_number}</div><div className="mt-1 text-[11px] text-muted">Expires {chosenBatch.expiry_date} · {chosenBatch.quantity} units available</div></div>
                <StatusBadge status={chosenBatch.status} />
              </div>
            )}
            <Field label="Quantity to dispense">
              <input type="number" min="1" step="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} className={inputClass} />
              {chosenBatch && Number(quantity) > chosenBatch.quantity && <span className="mt-1.5 block text-[11px] font-semibold text-rose-600">This exceeds available stock. Submit to demonstrate the database guard.</span>}
            </Field>
            <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
              <span className="text-brand">✓</span>
              <p className="text-[11px] leading-5 text-slate-600">Expiry date and quantity are checked inside one SQLite transaction. Invalid attempts are logged without changing stock.</p>
            </div>
            <Button type="submit" disabled={busy || !batchId} className="w-full py-3">{busy ? "Checking stock…" : "Confirm dispense"}</Button>
          </form>
        </Panel>

        <div className="space-y-5">
          <Panel title="Dispense guard" subtitle="Database-backed safeguards">
            <div className="space-y-4 p-5">
              <div className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-sm text-brand">01</span><div><div className="text-xs font-bold text-ink">Expiry check</div><p className="mt-1 text-[11px] leading-5 text-muted">A batch with expiry date on or before today is rejected.</p></div></div>
              <div className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-sm text-brand">02</span><div><div className="text-xs font-bold text-ink">Quantity check</div><p className="mt-1 text-[11px] leading-5 text-muted">Requested units must be positive and no greater than the current batch quantity.</p></div></div>
              <div className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-sm text-brand">03</span><div><div className="text-xs font-bold text-ink">Atomic audit</div><p className="mt-1 text-[11px] leading-5 text-muted">Stock update and successful audit record commit together. Rejections are recorded too.</p></div></div>
            </div>
          </Panel>
          <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5">
            <div className="mb-2 flex items-center gap-2"><Badge tone="warning">Demo scenario</Badge><span className="text-xs font-bold text-amber-950">Expired batch seed</span></div>
            <p className="text-xs leading-5 text-amber-900/80">Choose the expired Paracetamol batch <strong>PCM-2309</strong> to demonstrate the API refusing dispense and recording a blocked attempt.</p>
          </div>
        </div>
      </div>
    </>
  );
}
