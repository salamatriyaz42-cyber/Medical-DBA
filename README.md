# Smart Clinic & Pharmacy Stock & Expiry Guard

A local-first clinic inventory and pharmacy stock demo built with Next.js App Router, React, Tailwind CSS, and SQLite through Node's built-in synchronous `node:sqlite` module. No cloud account, native addon, or external database is needed.

## Run locally

Requirements: Node.js 22.13+ and npm.

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). SQLite initializes automatically in `data/clinic.sqlite` on the first application request, creates the schema and immutability triggers, and seeds two demo users plus batches covering expired, expiring-soon, low-stock, and healthy inventory. Node's bundled SQLite driver uses the standard SQLite file format and requires no separate installation step.

The demo role selector is a teaching aid, not production authentication. APIs accept the selected seeded user ID in `X-User-Id` and look up its current role in SQLite before performing protected operations.

## Database design and integrity

- `users`: Admin/Staff demo accounts and role constraint.
- `medicines`: unique, required medicine names and a configurable low-stock threshold.
- `stock_batches`: required medicine foreign key with `ON DELETE RESTRICT`; each medicine's batch number is unique; quantities cannot be negative and a provided unit price must be greater than zero.
- `activity_logs`: captures actor identity, role, action, medicine/batch, quantity change, details, and timestamp. SQLite `BEFORE UPDATE` and `BEFORE DELETE` triggers abort modifications, making the audit trail append-only.
- SQLite foreign-key enforcement is enabled when the connection starts. The DBA panel reports integrity status, constraints, and immutable triggers.

Dispense operations run as one SQLite transaction. Expired batches and invalid quantities create a committed `BLOCKED_ATTEMPT` record without changing stock. Successful stock deductions and their `DISPENSE` log entry commit together. Staff can search and dispense but cannot add catalog or stock data, inspect audit logs, or export/restore backups; those routes enforce the role server-side and log denied admin actions.

## Backup behavior

Admin can export a versioned JSON snapshot containing all four tables. Restore validates the snapshot and transactionally replaces users, medicines, and batches, then imports snapshot audit records only when their log IDs do not already exist. Existing audit entries are never updated or deleted; a `BACKUP_RESTORE` event is appended. This preserves the database's immutable-audit rule while allowing catalog and stock recovery.

The SQLite database and its WAL files are local runtime data and are excluded from version control.

## Three-step live demo

1. **Show monitoring and integrity:** Open Overview to point out the seeded expiry and low-stock alerts, then visit Audit logs & DBA to show foreign keys, integrity status, and immutable triggers.
2. **Demonstrate permissions and expiry guards:** Switch to Staff: Sara. Show that catalog creation and DBA tools are locked. Open Dispense, select the expired `PCM-2309` batch, and submit; the API blocks it and records the attempt. Then try an amount larger than a healthy batch's available quantity to demonstrate the quantity guard.
3. **Demonstrate admin operations and recovery:** Switch to Admin: Dr. Ali, add a medicine and batch, export a JSON backup, make an inventory change, then restore the saved snapshot. Confirm the inventory returns to the snapshot state and the audit log retains both the prior history and the restore event.
