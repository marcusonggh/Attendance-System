import type { Material, StockMovement } from "@/lib/types";

export interface PurchaseBatch {
  id: string;
  date: string;
  quantity: number;
  remaining: number;
  unitCost: number;
  supplier: string | null;
  // Postage paid on this purchase (the teacher's shipping cost).
  postageFee: number;
}

export interface MaterialStockBreakdown {
  // Weighted-average unit cost of the stock currently on hand, computed
  // by consuming purchase batches oldest-first (FIFO). When no stock
  // remains, falls back to the most recent batch's cost.
  averageUnitCost: number;
  batches: PurchaseBatch[];
}

// Work out which purchase batches make up a material's current stock and
// what each batch has left, consuming batches oldest-first (FIFO). The
// batch list is the source of truth: the card's stock total is the sum
// of batch remainings, corrected by stocktake adjustments.
//
// Adjustments come in two flavors (see migration 0017):
//   * batch-scoped (source_movement_id set): the counted correction for
//     exactly that batch — its remaining is clamped, never affecting
//     other batches;
//   * global (no source): applied to whatever the batches sum to, as a
//     batch of its own at the snapshot cost (positive delta) or by
//     trimming the newest batches first (negative delta).
export function stockBreakdown(
  material: Material,
  purchases: StockMovement[],
  issues: StockMovement[],
  adjustments: StockMovement[] = [],
): MaterialStockBreakdown {
  const sortedPurchases = purchases
    .filter((p) => p.material_id === material.id && p.type === "purchase")
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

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
        postageFee: Number(p.postage_fee ?? 0),
      });
    }
  }

  const materialAdjustments = adjustments
    .filter((a) => a.material_id === material.id && a.type === "adjustment")
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  for (const adj of materialAdjustments) {
    if (adj.source_movement_id) {
      // Batch-scoped: set that batch's remaining to its counted value.
      const batch = batches.find((b) => b.id === adj.source_movement_id);
      if (batch) {
        batch.remaining = Math.max(0, batch.remaining + adj.quantity);
      }
    } else if (adj.quantity > 0) {
      // Global positive: extra stock becomes its own batch at the
      // snapshot cost.
      batches.push({
        id: adj.id,
        date: adj.date,
        quantity: adj.quantity,
        remaining: adj.quantity,
        unitCost: Number(adj.unit_cost),
        supplier: null,
        postageFee: 0,
      });
    } else {
      // Global negative: trim the newest batches first so genuine
      // purchase history is preserved.
      let missing = -adj.quantity;
      for (let i = batches.length - 1; i >= 0 && missing > 0; i--) {
        const take = Math.min(batches[i].remaining, missing);
        batches[i].remaining -= take;
        missing -= take;
      }
    }
  }
  batches.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const liveBatches = batches.filter((b) => b.remaining > 0);
  const totalRemaining = liveBatches.reduce((sum, b) => sum + b.remaining, 0);
  const totalCost = liveBatches.reduce((sum, b) => sum + b.remaining * b.unitCost, 0);
  const averageUnitCost =
    totalRemaining > 0
      ? totalCost / totalRemaining
      : // No stock left: show the last known cost instead of 0 so the
        // card doesn't misleadingly read "cost RM0.00".
        (sortedPurchases.at(-1)
          ? Number(sortedPurchases.at(-1)!.unit_cost)
          : Number(material.unit_cost));

  return { averageUnitCost, batches: liveBatches };
}
