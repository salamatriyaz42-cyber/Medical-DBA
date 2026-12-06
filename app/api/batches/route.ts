import { NextRequest } from "next/server";
import db from "@/lib/db";
import { addLog, isResponse, jsonError, requireAdmin } from "@/lib/server";

function isValidDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export async function POST(request: NextRequest) {
  const user = requireAdmin(request);
  if (isResponse(user)) return user;

  let payload: { medicine_id?: unknown; batch_number?: unknown; quantity?: unknown; unit_price?: unknown; expiry_date?: unknown };
  try {
    payload = await request.json();
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }
  const medicineId = Number(payload.medicine_id);
  const batchNumber = typeof payload.batch_number === "string" ? payload.batch_number.trim() : "";
  const quantity = Number(payload.quantity);
  const unitPrice = Number(payload.unit_price);
  const expiryDate = typeof payload.expiry_date === "string" ? payload.expiry_date : "";
  if (!Number.isInteger(medicineId) || medicineId <= 0 || !batchNumber ||
      !Number.isInteger(quantity) || quantity < 0 || !Number.isFinite(unitPrice) || unitPrice <= 0 ||
      !isValidDate(expiryDate)) {
    return jsonError("Check the medicine, batch number, non-negative quantity, positive price, and expiry date.", 400);
  }
  const medicine = db.prepare("SELECT name FROM medicines WHERE id = ?").get(medicineId) as { name: string } | undefined;
  if (!medicine) return jsonError("Selected medicine was not found.", 404);
  try {
    const result = db.prepare(`
      INSERT INTO stock_batches (medicine_id, batch_number, quantity, unit_price, expiry_date)
      VALUES (?, ?, ?, ?, ?)
    `).run(medicineId, batchNumber, quantity, unitPrice, expiryDate);
    addLog(user, "ADD_BATCH", `Added stock batch at unit price ${unitPrice.toFixed(2)}.`, medicine.name, batchNumber, quantity);
    return Response.json({ id: Number(result.lastInsertRowid) }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      return jsonError("This batch number already exists for the selected medicine.", 409);
    }
    throw error;
  }
}
