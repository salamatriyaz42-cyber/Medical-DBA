import { NextRequest } from "next/server";
import db from "@/lib/db";
import { addLog, isResponse, jsonError, requireAdmin } from "@/lib/server";

export async function POST(request: NextRequest) {
  const user = requireAdmin(request);
  if (isResponse(user)) return user;

  let payload: { name?: unknown; generic_name?: unknown; category?: unknown; min_stock_threshold?: unknown };
  try {
    payload = await request.json();
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }
  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  const genericName = typeof payload.generic_name === "string" ? payload.generic_name.trim() : null;
  const category = typeof payload.category === "string" ? payload.category.trim() : null;
  const threshold = payload.min_stock_threshold === undefined ? 10 : Number(payload.min_stock_threshold);
  if (!name || name.length > 120 || !Number.isInteger(threshold) || threshold < 0) {
    return jsonError("Enter a medicine name and a non-negative whole-number stock threshold.", 400);
  }
  try {
    const result = db.prepare(`
      INSERT INTO medicines (name, generic_name, category, min_stock_threshold)
      VALUES (?, ?, ?, ?)
    `).run(name, genericName || null, category || null, threshold);
    addLog(user, "ADD_MEDICINE", `Added medicine with stock threshold ${threshold}.`, name);
    return Response.json({ id: Number(result.lastInsertRowid), name }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      return jsonError("A medicine with this name already exists.", 409);
    }
    throw error;
  }
}
