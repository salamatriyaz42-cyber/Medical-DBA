import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const dataDirectory = path.join(process.cwd(), "data");
fs.mkdirSync(dataDirectory, { recursive: true });

const globalForDb = globalThis as typeof globalThis & { clinicDb?: DatabaseSync };
const db =
  globalForDb.clinicDb ??
  new DatabaseSync(path.join(dataDirectory, "clinic.sqlite"));

if (process.env.NODE_ENV !== "production") globalForDb.clinicDb = db;

db.exec("PRAGMA busy_timeout = 5000");
db.exec("PRAGMA foreign_keys = ON");
db.exec("PRAGMA journal_mode = WAL");

export function transaction<T>(callback: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = callback();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'STAFF')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS medicines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    generic_name TEXT,
    category TEXT,
    min_stock_threshold INTEGER NOT NULL DEFAULT 10 CHECK (min_stock_threshold >= 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS stock_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE RESTRICT,
    batch_number TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity >= 0),
    unit_price REAL CHECK (unit_price > 0),
    expiry_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (medicine_id, batch_number)
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    user_name TEXT NOT NULL,
    user_role TEXT NOT NULL CHECK (user_role IN ('ADMIN', 'STAFF')),
    action_type TEXT NOT NULL CHECK (
      action_type IN ('ADD_MEDICINE', 'ADD_BATCH', 'DISPENSE', 'BLOCKED_ATTEMPT', 'BACKUP_EXPORT', 'BACKUP_RESTORE')
    ),
    medicine_name TEXT,
    batch_number TEXT,
    quantity_changed INTEGER,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TRIGGER IF NOT EXISTS activity_logs_no_update
  BEFORE UPDATE ON activity_logs
  BEGIN
    SELECT RAISE(ABORT, 'activity_logs are immutable');
  END;

  CREATE TRIGGER IF NOT EXISTS activity_logs_no_delete
  BEFORE DELETE ON activity_logs
  BEGIN
    SELECT RAISE(ABORT, 'activity_logs are immutable');
  END;
`);

const userCount = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
if (userCount.count === 0) {
  const seed = () => {
    const insert = db.prepare("INSERT OR IGNORE INTO users (name, email, role) VALUES (?, ?, ?)");
    insert.run("Dr. Ali", "ali@smartclinic.local", "ADMIN");
    insert.run("Sara", "sara@smartclinic.local", "STAFF");
  };
  transaction(seed);
}

const medicineCount = db.prepare("SELECT COUNT(*) AS count FROM medicines").get() as { count: number };
if (medicineCount.count === 0) {
  const seed = () => {
    const addMedicine = db.prepare(
      "INSERT OR IGNORE INTO medicines (name, generic_name, category, min_stock_threshold) VALUES (?, ?, ?, ?)"
    );
    const addBatch = db.prepare(`
      INSERT OR IGNORE INTO stock_batches (medicine_id, batch_number, quantity, unit_price, expiry_date)
      VALUES (?, ?, ?, ?, ?)
    `);
    addMedicine.run("Paracetamol 500mg", "Paracetamol", "Pain relief", 30);
    addMedicine.run("Amoxicillin 250mg", "Amoxicillin", "Antibiotic", 20);
    addMedicine.run("Cetirizine 10mg", "Cetirizine", "Allergy", 15);
    addMedicine.run("Omeprazole 20mg", "Omeprazole", "Digestive health", 10);
    const medicineId = db.prepare("SELECT id FROM medicines WHERE name = ?");
    const paracetamol = Number((medicineId.get("Paracetamol 500mg") as { id: number }).id);
    const amoxicillin = Number((medicineId.get("Amoxicillin 250mg") as { id: number }).id);
    const cetirizine = Number((medicineId.get("Cetirizine 10mg") as { id: number }).id);
    const omeprazole = Number((medicineId.get("Omeprazole 20mg") as { id: number }).id);
    addBatch.run(paracetamol, "PCM-2401", 85, 0.12, "2027-05-30");
    addBatch.run(paracetamol, "PCM-2309", 18, 0.1, "2026-11-18");
    addBatch.run(amoxicillin, "AMX-2406", 12, 0.34, "2026-12-19");
    addBatch.run(cetirizine, "CTZ-2402", 7, 0.18, "2027-08-12");
    addBatch.run(omeprazole, "OMZ-2304", 24, 0.28, "2026-10-01");
  };
  transaction(seed);
}

export default db;
