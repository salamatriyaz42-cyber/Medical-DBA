import { NextRequest } from "next/server";
import db from "@/lib/db";
import { isResponse, requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = requireAdmin(request);
  if (isResponse(user)) return user;
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const search = `%${query}%`;
  const logs = db.prepare(`
    SELECT id, user_id, user_name, user_role, action_type, medicine_name,
      batch_number, quantity_changed, details, created_at
    FROM activity_logs
    WHERE ? = '' OR user_name LIKE ? OR action_type LIKE ? OR medicine_name LIKE ?
      OR batch_number LIKE ? OR details LIKE ?
    ORDER BY id DESC LIMIT 500
  `).all(query, search, search, search, search, search);
  const triggers = db.prepare(`
    SELECT name FROM sqlite_master WHERE type = 'trigger' AND name IN ('activity_logs_no_update', 'activity_logs_no_delete')
    ORDER BY name
  `).all() as Array<{ name: string }>;
  return Response.json({
    logs,
    health: {
      foreignKeysEnabled: Number((db.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number } | undefined)?.foreign_keys) === 1,
      integrityCheck: (db.prepare("PRAGMA integrity_check").get() as { integrity_check: string } | undefined)?.integrity_check ?? "unknown",
      immutableTriggers: triggers,
      expectedTriggers: 2,
      constraints: [
        "UNIQUE medicines.name",
        "FOREIGN KEY stock_batches.medicine_id → medicines.id (ON DELETE RESTRICT)",
        "UNIQUE stock_batches(medicine_id, batch_number)",
        "CHECK stock_batches.quantity >= 0",
        "CHECK stock_batches.unit_price > 0",
        "CHECK user role and audit action type"
      ]
    }
  });
}
