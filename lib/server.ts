import type { NextRequest } from "next/server";
import db from "@/lib/db";

export type ActiveUser = {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "STAFF";
};

export function getActiveUser(request: NextRequest): ActiveUser | null {
  const rawId = request.headers.get("x-user-id");
  if (!rawId) return null;
  if (!/^[1-9]\d*$/.test(rawId)) return null;
  return (
    (db.prepare("SELECT id, name, email, role FROM users WHERE id = ?").get(Number(rawId)) as ActiveUser | undefined) ??
    null
  );
}

export function addLog(
  user: ActiveUser,
  actionType: string,
  details: string,
  medicineName: string | null = null,
  batchNumber: string | null = null,
  quantityChanged: number | null = null
) {
  db.prepare(`
    INSERT INTO activity_logs
      (user_id, user_name, user_role, action_type, medicine_name, batch_number, quantity_changed, details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(user.id, user.name, user.role, actionType, medicineName, batchNumber, quantityChanged, details);
}

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export function requireUser(request: NextRequest): ActiveUser | Response {
  const user = getActiveUser(request);
  return user ?? jsonError("Select a valid demo user.", 401);
}

export function requireAdmin(request: NextRequest): ActiveUser | Response {
  const user = getActiveUser(request);
  if (!user) return jsonError("Select a valid demo user.", 401);
  if (user.role !== "ADMIN") {
    addLog(user, "BLOCKED_ATTEMPT", "Staff user attempted an admin-only action.");
    return jsonError("Forbidden: this action requires an Admin account.", 403);
  }
  return user;
}

export function isResponse(value: ActiveUser | Response): value is Response {
  return value instanceof Response;
}
