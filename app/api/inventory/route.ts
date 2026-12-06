import db from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const rows = db.prepare(`
    SELECT m.id AS medicine_id, m.name, m.generic_name, m.category,
      m.min_stock_threshold, b.id AS batch_id, b.batch_number, b.quantity,
      b.unit_price, b.expiry_date
    FROM medicines m LEFT JOIN stock_batches b ON b.medicine_id = m.id
    ORDER BY m.name, b.expiry_date
  `).all() as Array<{
    medicine_id: number;
    name: string;
    generic_name: string | null;
    category: string | null;
    min_stock_threshold: number;
    batch_id: number | null;
    batch_number: string | null;
    quantity: number | null;
    unit_price: number | null;
    expiry_date: string | null;
  }>;

  const medicines = new Map<number, {
    id: number;
    name: string;
    generic_name: string | null;
    category: string | null;
    min_stock_threshold: number;
    total_quantity: number;
    batches: Array<Record<string, string | number>>;
  }>();
  for (const row of rows) {
    let medicine = medicines.get(row.medicine_id);
    if (!medicine) {
      medicine = {
        id: row.medicine_id,
        name: row.name,
        generic_name: row.generic_name,
        category: row.category,
        min_stock_threshold: row.min_stock_threshold,
        total_quantity: 0,
        batches: []
      };
      medicines.set(row.medicine_id, medicine);
    }
    if (row.batch_id !== null && row.batch_number !== null && row.expiry_date !== null && row.quantity !== null) {
      medicine.total_quantity += row.quantity;
      medicine.batches.push({
        id: row.batch_id,
        batch_number: row.batch_number,
        quantity: row.quantity,
        unit_price: row.unit_price ?? 0,
        expiry_date: row.expiry_date,
        status: row.expiry_date <= today ? "Expired" : row.expiry_date <= soon ? "Expiring Soon" : "Healthy"
      });
    }
  }
  return Response.json({ medicines: Array.from(medicines.values()) });
}
