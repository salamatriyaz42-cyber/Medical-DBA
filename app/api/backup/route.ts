import { NextRequest } from "next/server";
import db, { transaction } from "@/lib/db";
import { addLog, isResponse, jsonError, requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

type SnapshotUser = { id: number; name: string; email: string; role: "ADMIN" | "STAFF"; created_at?: string };
type SnapshotMedicine = {
  id: number;
  name: string;
  generic_name: string | null;
  category: string | null;
  min_stock_threshold: number;
  created_at?: string;
};
type SnapshotBatch = {
  id: number;
  medicine_id: number;
  batch_number: string;
  quantity: number;
  unit_price: number;
  expiry_date: string;
  created_at?: string;
};
type SnapshotLog = {
  id: number;
  user_id: number;
  user_name: string;
  user_role: "ADMIN" | "STAFF";
  action_type: string;
  medicine_name?: string | null;
  batch_number?: string | null;
  quantity_changed?: number | null;
  details?: string | null;
  created_at?: string;
};
type Snapshot = {
  schemaVersion: number;
  exportedAt: string;
  tables: {
    users: SnapshotUser[];
    medicines: SnapshotMedicine[];
    stock_batches: SnapshotBatch[];
    activity_logs: SnapshotLog[];
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

function validSnapshot(value: unknown): value is Snapshot {
  if (!isRecord(value) || value.schemaVersion !== 1 || !isRecord(value.tables)) return false;
  const tables = value.tables;
  if (!Array.isArray(tables.users) || !Array.isArray(tables.medicines) ||
      !Array.isArray(tables.stock_batches) || !Array.isArray(tables.activity_logs)) return false;
  if (!tables.users.every((row: unknown) => isRecord(row) && Number.isInteger(row.id) && Number(row.id) > 0 &&
      typeof row.name === "string" && typeof row.email === "string" &&
      (row.role === "ADMIN" || row.role === "STAFF") &&
      (row.created_at === undefined || typeof row.created_at === "string"))) return false;
  if (!tables.medicines.every((row: unknown) => isRecord(row) && Number.isInteger(row.id) && Number(row.id) > 0 &&
      typeof row.name === "string" && row.name.length > 0 && Number.isInteger(row.min_stock_threshold) &&
      Number(row.min_stock_threshold) >= 0 &&
      (row.generic_name === null || typeof row.generic_name === "string") &&
      (row.category === null || typeof row.category === "string") &&
      (row.created_at === undefined || typeof row.created_at === "string"))) return false;
  if (!tables.stock_batches.every((row: unknown) => isRecord(row) && Number.isInteger(row.id) && Number(row.id) > 0 &&
      Number.isInteger(row.medicine_id) && Number(row.medicine_id) > 0 && typeof row.batch_number === "string" &&
      Number.isInteger(row.quantity) && Number(row.quantity) >= 0 && typeof row.unit_price === "number" &&
      row.unit_price > 0 && typeof row.expiry_date === "string" &&
      validDate(row.expiry_date) &&
      (row.created_at === undefined || typeof row.created_at === "string"))) return false;
  const actionTypes = ["ADD_MEDICINE", "ADD_BATCH", "DISPENSE", "BLOCKED_ATTEMPT", "BACKUP_EXPORT", "BACKUP_RESTORE"];
  return tables.activity_logs.every((row: unknown) => isRecord(row) && Number.isInteger(row.id) && Number(row.id) > 0 &&
    Number.isInteger(row.user_id) && Number(row.user_id) > 0 && typeof row.user_name === "string" &&
    (row.user_role === "ADMIN" || row.user_role === "STAFF") &&
    typeof row.action_type === "string" && actionTypes.includes(row.action_type) &&
    (row.medicine_name === undefined || row.medicine_name === null || typeof row.medicine_name === "string") &&
    (row.batch_number === undefined || row.batch_number === null || typeof row.batch_number === "string") &&
    (row.quantity_changed === undefined || row.quantity_changed === null || Number.isInteger(row.quantity_changed)) &&
    (row.details === undefined || row.details === null || typeof row.details === "string") &&
    (row.created_at === undefined || typeof row.created_at === "string"));
}

function getSnapshot(): Snapshot {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    tables: {
      users: db.prepare("SELECT id, name, email, role, created_at FROM users ORDER BY id").all() as SnapshotUser[],
      medicines: db.prepare("SELECT id, name, generic_name, category, min_stock_threshold, created_at FROM medicines ORDER BY id").all() as SnapshotMedicine[],
      stock_batches: db.prepare("SELECT id, medicine_id, batch_number, quantity, unit_price, expiry_date, created_at FROM stock_batches ORDER BY id").all() as SnapshotBatch[],
      activity_logs: db.prepare("SELECT id, user_id, user_name, user_role, action_type, medicine_name, batch_number, quantity_changed, details, created_at FROM activity_logs ORDER BY id").all() as SnapshotLog[]
    }
  };
}

export async function GET(request: NextRequest) {
  const user = requireAdmin(request);
  if (isResponse(user)) return user;
  addLog(user, "BACKUP_EXPORT", "Exported a complete JSON database snapshot.");
  const snapshot = getSnapshot();
  return new Response(JSON.stringify(snapshot, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="smart-clinic-backup-${new Date().toISOString().slice(0, 10)}.json"`
    }
  });
}

export async function POST(request: NextRequest) {
  const user = requireAdmin(request);
  if (isResponse(user)) return user;
  const body = await request.text();
  if (body.length > 10_000_000) return jsonError("Backup file exceeds the 10 MB limit.", 413);
  let snapshot: unknown;
  try {
    snapshot = JSON.parse(body);
  } catch {
    return jsonError("Backup file is not valid JSON.", 400);
  }
  if (!validSnapshot(snapshot)) {
    return jsonError("Backup format is invalid or uses an unsupported schema version.", 400);
  }
  if (!snapshot.tables.users.some((entry) => entry.id === user.id && entry.role === "ADMIN")) {
    return jsonError("Backup does not contain the active Admin demo user.", 400);
  }
  if (!snapshot.tables.users.some((entry) => entry.role === "ADMIN") ||
      !snapshot.tables.users.some((entry) => entry.role === "STAFF")) {
    return jsonError("Backup must include at least one Admin and one Staff user.", 400);
  }

  const restore = () => transaction(() => {
    db.prepare("DELETE FROM stock_batches").run();
    db.prepare("DELETE FROM medicines").run();
    db.prepare("DELETE FROM users").run();

    const insertUser = db.prepare("INSERT INTO users (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)");
    for (const row of snapshot.tables.users) {
      insertUser.run(row.id, row.name, row.email, row.role, row.created_at ?? new Date().toISOString());
    }
    const insertMedicine = db.prepare(`
      INSERT INTO medicines (id, name, generic_name, category, min_stock_threshold, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const row of snapshot.tables.medicines) {
      insertMedicine.run(row.id, row.name, row.generic_name, row.category, row.min_stock_threshold, row.created_at ?? new Date().toISOString());
    }
    const insertBatch = db.prepare(`
      INSERT INTO stock_batches (id, medicine_id, batch_number, quantity, unit_price, expiry_date, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const row of snapshot.tables.stock_batches) {
      insertBatch.run(row.id, row.medicine_id, row.batch_number, row.quantity, row.unit_price, row.expiry_date, row.created_at ?? new Date().toISOString());
    }
    const insertLog = db.prepare(`
      INSERT OR IGNORE INTO activity_logs
        (id, user_id, user_name, user_role, action_type, medicine_name, batch_number, quantity_changed, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const row of snapshot.tables.activity_logs) {
      insertLog.run(row.id, row.user_id, row.user_name, row.user_role, row.action_type, row.medicine_name ?? null,
        row.batch_number ?? null, row.quantity_changed ?? null, row.details ?? null, row.created_at ?? new Date().toISOString());
    }
    addLog(user, "BACKUP_RESTORE", "Restored users, medicines, and batches from a JSON snapshot; existing audit entries were preserved.");
  });
  try {
    restore();
  } catch (error) {
    if (error instanceof Error && (error.message.includes("constraint") || error.message.includes("FOREIGN KEY"))) {
      return jsonError(`Restore rejected by database integrity rules: ${error.message}`, 400);
    }
    throw error;
  }
  return Response.json({ message: "Snapshot restored. Existing immutable audit entries were preserved." });
}
