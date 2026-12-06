import db from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const medicines = db.prepare(`
    SELECT m.id, m.name, m.generic_name, m.category, m.min_stock_threshold,
      COALESCE(SUM(b.quantity), 0) AS total_quantity
    FROM medicines m LEFT JOIN stock_batches b ON b.medicine_id = m.id
    GROUP BY m.id ORDER BY m.name
  `).all();
  const batches = db.prepare(`
    SELECT b.id, b.batch_number, b.quantity, b.expiry_date, b.unit_price,
      m.id AS medicine_id, m.name AS medicine_name
    FROM stock_batches b JOIN medicines m ON m.id = b.medicine_id
    ORDER BY b.expiry_date
  `).all() as Array<{
    id: number;
    batch_number: string;
    quantity: number;
    expiry_date: string;
    unit_price: number;
    medicine_id: number;
    medicine_name: string;
  }>;
  const lowStock = (medicines as Array<{ id: number; total_quantity: number; min_stock_threshold: number; name: string }>)
    .filter((medicine) => medicine.total_quantity <= medicine.min_stock_threshold)
    .map((medicine) => ({
      id: medicine.id,
      medicine_name: medicine.name,
      quantity: medicine.total_quantity,
      threshold: medicine.min_stock_threshold
    }));

  return Response.json({
    summary: {
      totalMedicines: medicines.length,
      totalStockUnits: (medicines as Array<{ total_quantity: number }>).reduce((sum, item) => sum + item.total_quantity, 0),
      expiringSoon: batches.filter((batch) => batch.expiry_date > today && batch.expiry_date <= soon).length,
      expiredBatches: batches.filter((batch) => batch.expiry_date <= today).length,
      lowStockAlerts: lowStock.length
    },
    batches: batches.map((batch) => ({
      ...batch,
      status: batch.expiry_date <= today ? "Expired" : batch.expiry_date <= soon ? "Expiring Soon" : "Healthy"
    })),
    lowStock
  });
}
