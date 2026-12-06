"use client";

import { ChangeEvent, useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/app-context";
import { Alert, Badge, Button, EmptyState, inputClass, PageHeading, Panel } from "@/components/ui";

type Activity = {
  id: number;
  user_name: string;
  user_role: string;
  action_type: string;
  medicine_name: string | null;
  batch_number: string | null;
  quantity_changed: number | null;
  details: string | null;
  created_at: string;
};
type Health = {
  foreignKeysEnabled: boolean;
  integrityCheck: string;
  immutableTriggers: Array<{ name: string }>;
  expectedTriggers: number;
  constraints: string[];
};

const actionTone: Record<string, "success" | "danger" | "warning" | "info" | "neutral"> = {
  DISPENSE: "success",
  BLOCKED_ATTEMPT: "danger",
  ADD_MEDICINE: "info",
  ADD_BATCH: "info",
  BACKUP_EXPORT: "neutral",
  BACKUP_RESTORE: "warning"
};

export default function LogsPage() {
  const { user, request } = useApp();
  const [logs, setLogs] = useState<Activity[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (user.role !== "ADMIN") return;
    const response = await request(`/api/logs?q=${encodeURIComponent(search)}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not load audit logs.");
    setLogs(result.logs);
    setHealth(result.health);
  }, [request, search, user.role]);
  useEffect(() => { load().catch((reason) => setError(reason instanceof Error ? reason.message : "Could not load logs.")); }, [load]);

  async function exportBackup() {
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await request("/api/backup");
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? "Backup export failed.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `smart-clinic-backup-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setSuccess("Backup exported. The export event is included in the downloaded snapshot.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Backup export failed.");
    } finally { setBusy(false); }
  }

  async function restoreBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await request("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: await file.text()
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Backup restore failed.");
      setSuccess(result.message);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Backup restore failed.");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  if (user.role !== "ADMIN") {
    return (
      <>
        <PageHeading eyebrow="Database administration" title="Audit logs & DBA tools" description="Review the append-only audit trail and verify database integrity." />
        <Alert tone="info">Audit logs and database backup tools are restricted to Admin. Switch to Admin: Dr. Ali to continue.</Alert>
      </>
    );
  }

  return (
    <>
      <PageHeading eyebrow="Database administration" title="Audit logs & DBA tools" description="Review the append-only audit trail, inspect active integrity safeguards, and manage local snapshots." />
      {(error || success) && <div className="mb-4">{error ? <Alert>{error}</Alert> : <Alert tone="success">{success}</Alert>}</div>}

      <Panel title="Database health & backup" subtitle="SQLite integrity and enforced constraints">
        <div className="grid gap-0 divide-y divide-slate-100 md:grid-cols-[1fr_auto] md:divide-y-0">
          <div className="p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap gap-2">
              <Badge tone={health?.foreignKeysEnabled ? "success" : "danger"}>Foreign keys {health?.foreignKeysEnabled ? "ON" : "…"}</Badge>
              <Badge tone={health?.integrityCheck === "ok" ? "success" : "warning"}>Integrity: {health?.integrityCheck ?? "checking"}</Badge>
              <Badge tone={health?.immutableTriggers.length === health?.expectedTriggers ? "success" : "danger"}>Immutable triggers {health ? `${health.immutableTriggers.length}/${health.expectedTriggers}` : "…"}</Badge>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(health?.constraints ?? []).map((constraint) => <div key={constraint} className="flex items-center gap-2 text-[11px] text-slate-600"><span className="text-brand">✓</span>{constraint}</div>)}
            </div>
            {health && health.immutableTriggers.length > 0 && <div className="mt-4 text-[10px] text-muted">Triggers: {health.immutableTriggers.map((trigger) => trigger.name).join(" · ")}</div>}
          </div>
          <div className="flex flex-col justify-center gap-2 border-t border-slate-100 p-5 md:border-l md:border-t-0 sm:p-6">
            <Button onClick={exportBackup} disabled={busy}>{busy ? "Working…" : "↓ Export JSON backup"}</Button>
            <label className={`inline-flex cursor-pointer items-center justify-center rounded-xl border border-line px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 ${busy ? "pointer-events-none opacity-50" : ""}`}>
              ↑ Restore from backup
              <input type="file" accept=".json,application/json" className="sr-only" onChange={restoreBackup} disabled={busy} />
            </label>
            <p className="max-w-[200px] text-center text-[10px] leading-4 text-muted">Restore replaces catalog data; the existing immutable audit trail is preserved.</p>
          </div>
        </div>
      </Panel>

      <Panel className="mt-5" title="Activity trail" subtitle="Append-only records · newest first" action={<Badge>{logs.length} records</Badge>}>
        <div className="border-b border-slate-100 bg-slate-50/50 p-4">
          <label className="relative block">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">⌕</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search action, user, medicine, batch, or details" className={`${inputClass} pl-9`} />
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead className="bg-white text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3">Action</th><th className="px-4 py-3">Medicine / batch</th><th className="px-4 py-3">Change</th><th className="px-4 py-3">User</th><th className="px-5 py-3">Date & details</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((entry) => (
                <tr key={entry.id} className="align-top text-xs">
                  <td className="px-5 py-4"><Badge tone={actionTone[entry.action_type] ?? "neutral"}>{entry.action_type.replaceAll("_", " ")}</Badge></td>
                  <td className="px-4 py-4"><div className="font-semibold text-slate-700">{entry.medicine_name ?? "—"}</div><div className="mt-1 text-[10px] text-muted">{entry.batch_number ?? ""}</div></td>
                  <td className={`px-4 py-4 font-bold ${entry.quantity_changed && entry.quantity_changed < 0 ? "text-rose-600" : "text-slate-600"}`}>{entry.quantity_changed === null ? "—" : `${entry.quantity_changed > 0 ? "+" : ""}${entry.quantity_changed}`}</td>
                  <td className="px-4 py-4"><div className="font-semibold text-slate-700">{entry.user_name}</div><div className="mt-1 text-[10px] text-muted">{entry.user_role}</div></td>
                  <td className="max-w-[300px] px-5 py-4"><div className="text-slate-600">{entry.created_at}</div><div className="mt-1 leading-4 text-muted">{entry.details}</div></td>
                </tr>
              ))}
              {logs.length === 0 && <tr><td colSpan={5}><EmptyState>No audit records match that search.</EmptyState></td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className="mt-4 flex items-center gap-2 text-[10px] text-muted"><span className="text-brand">●</span> UPDATE and DELETE operations on activity_logs are blocked by SQLite triggers.</div>
    </>
  );
}
