import type { Material, StockMovement } from "@/lib/types";

export interface PurchaseBatch {
  id: string;
  date: string;
  quantity: number;
  remaining: number;
  unitCost: number;
  supplier: string | null;
}

export interface MaterialStockBreakdown {
  // Weighted-average unit cost of the stock currently on hand, computed
  // by consuming purchase batches oldest-first (FIFO). When no stock
  // remains, falls back to the most recent batch's cost.
  averageUnitCost: number;
  batches: PurchaseBatch[];
}

// Work out which purchase batches make up a material's current stock and
// what each batch has left, consuming batches oldest-first. `issues`
// should contain every issue movement for this material (total consumed
// = sum of quantities). Used for display on the inventory card.
export function stockBreakdown(
  material: Material,
  purchases: StockMovement[],
  issues: StockMovement[],
): MaterialStockBreakdown {
  const sortedPurchases = purchases
    .filter((p) => p.material_id === material.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at));

  let consumed = issues
    .filter((i) => i.material_id === material.id)
    .reduce((sum, i) => sum + i.quantity, 0);

  const batches: PurchaseBatch[] = [];
  for (const p of sortedPurchases) {
    const remaining = Math.max(0, p.quantity - consumed);
    consumed = Math.max(0, consumed - p.quantity);
    if (remaining > 0) {
      batches.push({
        id: p.id,
        date: p.date,
        quantity: p.quantity,
        remaining,
        unitCost: Number(p.unit_cost),
        supplier: p.supplier,
      });
    }
  }

  const totalRemaining = batches.reduce((sum, b) => sum + b.remaining, 0);
  const totalCost = batches.reduce((sum, b) => sum + b.remaining * b.unitCost, 0);
  const averageUnitCost =
    totalRemaining > 0
      ? totalCost / totalRemaining
      : // No stock left: show the last known cost instead of 0 so the
        // card doesn't misleadingly read "cost RM0.00".
        (sortedPurchases.at(-1) ? Number(sortedPurchases.at(-1)!.unit_cost) : Number(material.unit_cost));

  return { averageUnitCost, batches };
}
