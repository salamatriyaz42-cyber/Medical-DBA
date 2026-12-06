import db from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const users = db.prepare("SELECT id, name, email, role FROM users ORDER BY id").all();
  return Response.json({ users });
}
