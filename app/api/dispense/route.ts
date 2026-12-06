import { NextRequest } from "next/server";
import db, { transaction } from "@/lib/db";
import { addLog, isResponse, jsonError, requireUser } from "@/lib/server";

type DispenseResult = { ok: true; quantity: number } | { ok: false; error: string };

export async function POST(request: NextRequest) {
  const user = requireUser(request);
  if (isResponse(user)) return user;

  let payload: { batch_id?: unknown; quantity?: unknown };
  try {
    payload = await request.json();
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }
  const batchId = Number(payload.batch_id);
  const quantity = Number(payload.quantity);
  if (!Number.isInteger(batchId) || batchId <= 0 || !Number.isInteger(quantity)) {
    transaction(() => addLog(user, "BLOCKED_ATTEMPT", "Dispense rejected: invalid batch or quantity input."));
    return jsonError("Select a batch and enter a whole-number quantity.", 400);
  }

  const result = transaction((): DispenseResult => {
    const row = db.prepare(`
      SELECT b.id, b.batch_number, b.quantity AS available, b.expiry_date, m.name AS medicine_name
      FROM stock_batches b JOIN medicines m ON m.id = b.medicine_id WHERE b.id = ?
    `).get(batchId) as {
      id: number;
      batch_number: string;
      available: number;
      expiry_date: string;
      medicine_name: string;
    } | undefined;
    if (!row) {
      addLog(user, "BLOCKED_ATTEMPT", "Dispense rejected: selected batch does not exist.");
      return { ok: false, error: "Selected batch was not found." };
    }
    const today = new Date().toISOString().slice(0, 10);
    if (row.expiry_date <= today) {
      addLog(user, "BLOCKED_ATTEMPT", "Cannot dispense expired batch.", row.medicine_name, row.batch_number, quantity);
      return { ok: false, error: "Cannot dispense expired batch" };
    }
    if (quantity <= 0 || quantity > row.available) {
      addLog(
        user,
        "BLOCKED_ATTEMPT",
        "Insufficient stock — quantity cannot drop below 0",
        row.medicine_name,
        row.batch_number,
        quantity
      );
      return { ok: false, error: "Insufficient stock — quantity cannot drop below 0" };
    }
    db.prepare("UPDATE stock_batches SET quantity = quantity - ? WHERE id = ?").run(quantity, batchId);
    addLog(user, "DISPENSE", "Medicine dispensed successfully.", row.medicine_name, row.batch_number, -quantity);
    return { ok: true, quantity: row.available - quantity };
  });
  if (!result.ok) return jsonError(result.error, 400);
  return Response.json({ message: "Dispense completed.", remaining_quantity: result.quantity });
}
