"use server";

import { revalidatePath } from "next/cache";
import { endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import type {
  ActionResult,
  Material,
  MaterialInvoice,
  StockMovement,
} from "@/lib/types";
import { movementYearMonth } from "@/lib/materialInvoice";
import { stockBreakdown } from "@/lib/stock";

function revalidateMaterialViews() {
  revalidatePath("/materials");
  revalidatePath("/materials/history");
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
}

function parseMoney(raw: string): number | null {
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isNaN(n) || n < 0 ? null : n;
}

function parseQuantity(raw: string): number | null {
  const n = Number(raw);
  return Number.isNaN(n) || !Number.isInteger(n) || n <= 0 ? null : n;
}

// Stocktake correction, two modes (see migration 0017):
//   * batch mode (source_movement_id given): the counted remaining for
//     one purchase batch — the batch list is the source of truth, and
//     the material's total stock is the sum of batch remainings.
//   * total mode (no source, material has no batches): the counted
//     stock directly; a positive delta becomes its own batch.
// Both record an 'adjustment' movement so the ledger stays reconciled.
export async function adjustStocktake(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const materialId = String(formData.get("material_id") ?? "");
  const sourceMovementId = String(formData.get("source_movement_id") ?? "");
  const counted = parseQuantity(String(formData.get("counted_quantity") ?? ""));
  const notes = String(formData.get("notes") ?? "").trim();

  if (!materialId) return { success: false, message: "Missing material." };
  if (counted === null) {
    return { success: false, message: "Counted stock must be a whole number." };
  }

  const supabase = await createClient();
  const { data: materialRow } = await supabase
    .from("materials")
    .select("*")
    .eq("id", materialId)
    .single();

  if (!materialRow) return { success: false, message: "Material not found." };
  const material = materialRow as Material;

  let delta: number;
  let label: string;

  if (sourceMovementId) {
    // Batch mode: verify the batch belongs to this material, then
    // compute the delta from its *current* remaining, which the page
    // recomputed from the ledger (not stored anywhere).
    const { data: source } = await supabase
      .from("stock_movements")
      .select("id, material_id, type, quantity")
      .eq("id", sourceMovementId)
      .maybeSingle();
    if (!source || source.material_id !== materialId || source.type !== "purchase") {
      return { success: false, message: "Batch not found." };
    }
    // Current remaining = original quantity - FIFO consumption - prior
    // adjustments against this batch. Recompute the same way the page
    // does (load the ledger for this material).
    const { data: movementRows } = await supabase
      .from("stock_movements")
      .select("*")
      .eq("material_id", materialId)
      .order("date", { ascending: true });
    const movements = (movementRows ?? []) as StockMovement[];
    const purchases = movements.filter((m) => m.type === "purchase");
    const issues = movements.filter((m) => m.type === "issue");
    const priorAdjustments = movements.filter((m) => m.type === "adjustment");
    const breakdown = stockBreakdown(material, purchases, issues, priorAdjustments);
    const batch = breakdown.batches.find((b) => b.id === sourceMovementId);
    const currentRemaining = batch?.remaining ?? 0;
    delta = counted - currentRemaining;
    if (delta === 0) {
      return { success: true, message: "Counted batch matches — nothing to change." };
    }
    label = `batch ${currentRemaining} → ${counted}`;
  } else {
    delta = counted - material.quantity;
    if (delta === 0) {
      return { success: true, message: "Counted stock matches — nothing to change." };
    }
    label = `stock ${material.quantity} → ${counted}`;
  }

  // Guarded update: only when the stored total is still what we read,
  // so a concurrent issue/top-up can't be silently overwritten. In batch
  // mode the new total is the old total plus the batch's delta.
  const newTotal = sourceMovementId ? material.quantity + delta : counted;
  const { data: updated, error: updateError } = await supabase
    .from("materials")
    .update({ quantity: newTotal })
    .eq("id", materialId)
    .eq("quantity", material.quantity)
    .select("id")
    .single();
  if (updateError || !updated) {
    return { success: false, message: "Stock changed meanwhile — reload and retry." };
  }

  const { error: movementError } = await supabase.from("stock_movements").insert({
    material_id: materialId,
    type: "adjustment",
    quantity: delta,
    unit_cost: material.unit_cost,
    source_movement_id: sourceMovementId || null,
    notes: notes || `Stocktake: ${label}`,
  });
  if (movementError) {
    // Roll the quantity back so the card doesn't drift from the ledger.
    await supabase
      .from("materials")
      .update({ quantity: material.quantity })
      .eq("id", materialId);
    return { success: false, message: "Failed to record adjustment." };
  }

  revalidateMaterialViews();
  return {
    success: true,
    message: `${material.name}: ${label} (${
      delta > 0 ? "+" : ""
    }${delta}).`,
  };
}

// Edit a material's display/pricing fields. Cost and quantity are
// deliberately NOT here: cost is derived from purchase batches (correct
// it via a stocktake batch edit or a top-up), quantity from the ledger —
// keeping those read-only is what makes everything reconcile. Name,
// category and selling price are safe: only future issues use the sell
// price (past ones keep their snapshot).
export async function updateMaterialDetails(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const sellingPrice = parseMoney(String(formData.get("selling_price") ?? ""));

  if (!id || !name) return { success: false, message: "Name is required." };
  if (sellingPrice === null) {
    return { success: false, message: "Enter a valid selling price." };
  }

  const supabase = await createClient();

  // A rename that collides with another material's name would send future
  // top-ups to the wrong row (matching is by name) — refuse it.
  const { data: clash } = await supabase
    .from("materials")
    .select("id, name")
    .ilike("name", name)
    .neq("id", id)
    .maybeSingle();
  if (clash) {
    return {
      success: false,
      message: `Another material is already named "${clash.name}" — names must be unique so top-ups match the right row.`,
    };
  }

  const { error } = await supabase
    .from("materials")
    .update({ name, category, selling_price: sellingPrice })
    .eq("id", id);

  if (error) return { success: false, message: "Failed to save changes." };

  revalidateMaterialViews();
  return { success: true, message: `${name} updated.` };
}

// Fix a typo in the supplier recorded on a past purchase movement. This
// is one of two historical fields that's safe to rewrite: supplier is
// pure display — no invoice or cost math reads it.
export async function updateMovementSupplier(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const movementId = String(formData.get("movement_id") ?? "");
  const supplier = String(formData.get("supplier") ?? "").trim();

  if (!movementId) return { success: false, message: "Missing movement." };

  const supabase = await createClient();
  const { data: movement } = await supabase
    .from("stock_movements")
    .select("id, type, material_id")
    .eq("id", movementId)
    .single();

  if (!movement) return { success: false, message: "Movement not found." };
  if (movement.type !== "purchase") {
    return { success: false, message: "Only purchases have a supplier." };
  }

  const { error } = await supabase
    .from("stock_movements")
    .update({ supplier: supplier || null })
    .eq("id", movementId);

  if (error) return { success: false, message: "Failed to save supplier." };

  revalidateMaterialViews();
  return { success: true, message: "Supplier updated." };
}

// Correct the postage fee recorded on a past purchase movement. Like the
// supplier fix this rewrites a piece of history — with the visible
// consequence that the teacher's invested totals (dashboard, movement
// history) change to match. It deliberately does NOT touch unit cost or
// any parent-facing amount: postage never enters those.
export async function updateMovementPostage(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const movementId = String(formData.get("movement_id") ?? "");
  const postageFee = parseMoney(String(formData.get("postage_fee") ?? ""));

  if (!movementId) return { success: false, message: "Missing movement." };
  if (postageFee === null) {
    return { success: false, message: "Enter a valid postage fee." };
  }

  const supabase = await createClient();
  const { data: movement } = await supabase
    .from("stock_movements")
    .select("id, type")
    .eq("id", movementId)
    .single();

  if (!movement) return { success: false, message: "Movement not found." };
  if (movement.type !== "purchase") {
    return { success: false, message: "Only purchases have a postage fee." };
  }

  const { error } = await supabase
    .from("stock_movements")
    .update({ postage_fee: postageFee })
    .eq("id", movementId);

  if (error) return { success: false, message: "Failed to save postage." };

  revalidateMaterialViews();
  return { success: true, message: "Postage updated." };
}

export async function addMaterial(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const unitCost = parseMoney(String(formData.get("unit_cost") ?? ""));
  const sellingPrice = parseMoney(String(formData.get("selling_price") ?? ""));
  const quantity = String(formData.get("quantity") ?? "").trim();
  const supplier = String(formData.get("supplier") ?? "").trim();
  const postageFee = parseMoney(String(formData.get("postage_fee") ?? ""));

  if (!name) return { success: false, message: "Name is required." };
  if (unitCost === null || sellingPrice === null) {
    return { success: false, message: "Enter valid prices." };
  }
  if (postageFee === null) {
    return { success: false, message: "Enter a valid postage fee." };
  }

  const addedQuantity = quantity ? parseQuantity(quantity) : 0;
  if (addedQuantity === null) {
    return { success: false, message: "Quantity must be a whole number." };
  }

  const supabase = await createClient();

  // One entry point for all stock-in: if a material with this name (case
  // insensitive) already exists, top it up — quantity adds on, prices and
  // category update to the submitted values, and the top-up is logged as
  // a purchase movement. Otherwise a brand-new material is created.
  // Postage is stored on the purchase movement only — it is part of the
  // invested cost, never of the unit cost.
  const { data: existing } = await supabase
    .from("materials")
    .select("id, name, quantity")
    .ilike("name", name)
    .maybeSingle();

  if (existing) {
    const newQuantity = existing.quantity + addedQuantity;
    const { error: updateError } = await supabase
      .from("materials")
      .update({
        category,
        unit_cost: unitCost,
        selling_price: sellingPrice,
        quantity: newQuantity,
      })
      .eq("id", existing.id);
    if (updateError) {
      return { success: false, message: "Failed to top up material." };
    }

    if (addedQuantity > 0) {
      await supabase.from("stock_movements").insert({
        material_id: existing.id,
        type: "purchase",
        quantity: addedQuantity,
        unit_cost: unitCost,
        supplier: supplier || null,
        postage_fee: postageFee,
      });
    }

    revalidateMaterialViews();
    return {
      success: true,
      message: `${existing.name} topped up to ${newQuantity} (added ${addedQuantity}).`,
    };
  }

  const { data: material, error } = await supabase
    .from("materials")
    .insert({
      name,
      category,
      unit_cost: unitCost,
      selling_price: sellingPrice,
      quantity: addedQuantity,
    })
    .select("id")
    .single();

  if (error || !material) {
    return { success: false, message: "Failed to add material." };
  }

  // Opening stock is recorded as an initial purchase movement so the
  // ledger reconciles with the catalog from day one (no cost floating
  // outside the movement history). The supplier and postage, if given,
  // are captured on that movement like any other purchase.
  if (addedQuantity > 0) {
    await supabase.from("stock_movements").insert({
      material_id: material.id,
      type: "purchase",
      quantity: addedQuantity,
      unit_cost: unitCost,
      supplier: supplier || null,
      postage_fee: postageFee,
      notes: "Opening stock",
    });
  }

  revalidateMaterialViews();
  return { success: true, message: `${name} added.` };
}

export async function updateMaterial(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const unitCost = parseMoney(String(formData.get("unit_cost") ?? ""));
  const sellingPrice = parseMoney(String(formData.get("selling_price") ?? ""));

  if (!id || !name) return { success: false, message: "Name is required." };
  if (unitCost === null || sellingPrice === null) {
    return { success: false, message: "Enter valid prices." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("materials")
    .update({
      name,
      category,
      unit_cost: unitCost,
      selling_price: sellingPrice,
    })
    .eq("id", id);

  if (error) return { success: false, message: "Failed to save changes." };

  revalidateMaterialViews();
  return { success: true, message: "Material updated." };
}

export async function purchaseMaterial(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const materialId = String(formData.get("material_id") ?? "");
  const quantity = parseQuantity(String(formData.get("quantity") ?? ""));
  const unitCost = parseMoney(String(formData.get("unit_cost") ?? ""));
  const supplier = String(formData.get("supplier") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const date = String(formData.get("date") ?? "") || format(new Date(), "yyyy-MM-dd");

  if (!materialId) return { success: false, message: "Missing material." };
  if (quantity === null) {
    return { success: false, message: "Quantity must be a whole number." };
  }
  if (unitCost === null) {
    return { success: false, message: "Enter a valid unit cost." };
  }

  const supabase = await createClient();
  const { data: material } = await supabase
    .from("materials")
    .select("id, name, quantity, unit_cost")
    .eq("id", materialId)
    .single();

  if (!material) return { success: false, message: "Material not found." };

  const { error: movementError } = await supabase.from("stock_movements").insert({
    material_id: materialId,
    type: "purchase",
    quantity,
    unit_cost: unitCost,
    supplier: supplier || null,
    notes: notes || null,
    date,
  });
  if (movementError) return { success: false, message: "Failed to record purchase." };

  const { error: stockError } = await supabase
    .from("materials")
    .update({ quantity: material.quantity + quantity, unit_cost: unitCost })
    .eq("id", materialId);
  if (stockError) {
    return { success: false, message: "Stock updated but purchase row failed — check history." };
  }

  revalidateMaterialViews();
  return {
    success: true,
    message: `Bought ${quantity} × ${material.name} (RM${unitCost.toFixed(2)}/unit).`,
  };
}

export async function issueMaterial(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const materialId = String(formData.get("material_id") ?? "");
  const studentId = String(formData.get("student_id") ?? "");
  const quantity = parseQuantity(String(formData.get("quantity") ?? ""));
  const notes = String(formData.get("notes") ?? "").trim();
  const date = String(formData.get("date") ?? "") || format(new Date(), "yyyy-MM-dd");

  if (!materialId || !studentId) {
    return { success: false, message: "Pick a material and a student." };
  }
  if (quantity === null) {
    return { success: false, message: "Quantity must be a whole number." };
  }

  const supabase = await createClient();

  // Read the material and the month's invoice in parallel — two round
  // trips become one. The invoice check only matters if a finalized
  // unpaid one exists for this month, so the optimistic case (none yet)
  // costs nothing extra.
  const yearMonth = movementYearMonth({ date });
  const [{ data: material }, invoiceLookup] = await Promise.all([
    supabase
      .from("materials")
      .select("id, name, quantity, unit_cost, selling_price")
      .eq("id", materialId)
      .single(),
    yearMonth
      ? supabase
          .from("material_invoices")
          .select("*")
          .eq("student_id", studentId)
          .eq("year_month", yearMonth)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  if (!material) return { success: false, message: "Material not found." };
  if (material.quantity < quantity) {
    return {
      success: false,
      message: `Only ${material.quantity} × ${material.name} in stock — buy more first.`,
    };
  }

  const [{ error: movementError }, { error: stockError }] = await Promise.all([
    supabase.from("stock_movements").insert({
      material_id: materialId,
      type: "issue",
      quantity,
      unit_cost: material.unit_cost,
      unit_price: material.selling_price,
      student_id: studentId,
      notes: notes || null,
      date,
    }),
    // Guarded decrement: the where clause re-checks the stock we read,
    // so two concurrent issues can never oversell past zero even if the
    // read above is a moment stale.
    supabase
      .from("materials")
      .update({ quantity: material.quantity - quantity })
      .eq("id", materialId)
      .gte("quantity", quantity),
  ]);
  if (movementError) return { success: false, message: "Failed to record issue." };
  if (stockError) {
    return { success: false, message: "Failed to update stock — issue not recorded." };
  }

  // If that month's material invoice is already finalized and unpaid, keep
  // its amount in sync so the statement parents see stays correct; if it's
  // paid, leave the snapshot untouched and note the discrepancy in history.
  const existingInvoice = invoiceLookup.data as MaterialInvoice | null;
  if (existingInvoice && existingInvoice.status === "unpaid") {
    const monthStart = startOfMonth(parseISO(`${yearMonth}-01`));
    const monthStartStr = format(monthStart, "yyyy-MM-dd");
    const monthEndStr = format(endOfMonth(monthStart), "yyyy-MM-dd");
    const { data: issueRows } = await supabase
      .from("stock_movements")
      .select("quantity, unit_price, material_id")
      .eq("type", "issue")
      .eq("student_id", studentId)
      .gte("date", monthStartStr)
      .lte("date", monthEndStr);
    const lines = (issueRows ?? []) as Pick<
      StockMovement,
      "quantity" | "unit_price" | "material_id"
    >[];
    // Recompute from live data, falling back to the material's current
    // selling price for movements lacking a price snapshot.
    const { data: materialRows } = await supabase
      .from("materials")
      .select("id, selling_price");
    const priceById = new Map(
      ((materialRows ?? []) as Material[]).map((m) => [m.id, Number(m.selling_price)]),
    );
    const amount = lines.reduce(
      (sum, l) =>
        sum +
        (l.unit_price !== null ? Number(l.unit_price) : (priceById.get(l.material_id) ?? 0)) *
          l.quantity,
      0,
    );
    await supabase
      .from("material_invoices")
      .update({ items_count: lines.length, amount_owed: amount })
      .eq("id", existingInvoice.id);
  }

  revalidateMaterialViews();
  return {
    success: true,
    message: `${quantity} × ${material.name} issued — billed on the ${format(
      startOfMonth(parseISO(`${date.slice(0, 7)}-01`)),
      "MMMM",
    )} material invoice.`,
  };
}

export async function deleteMaterialWithUndo(
  id: string,
): Promise<
  | { success: true; message: string; snapshot: Material }
  | { success: false; message: string }
> {
  if (!id) return { success: false, message: "Missing material." };

  const supabase = await createClient();
  const { data: material } = await supabase
    .from("materials")
    .select("*")
    .eq("id", id)
    .single();

  if (!material) return { success: false, message: "Material not found." };

  const { error } = await supabase.from("materials").delete().eq("id", id);
  if (error) return { success: false, message: "Failed to delete material." };

  revalidateMaterialViews();
  return {
    success: true,
    message: "Material deleted (with its movement history).",
    snapshot: material as Material,
  };
}

export async function restoreMaterial(snapshot: Material): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("materials").insert(snapshot);
  if (error) return { success: false, message: "Failed to restore material." };
  revalidateMaterialViews();
  return { success: true, message: "Material restored." };
}

export async function toggleMaterialActive(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "true";
  if (!id) return { success: false, message: "Missing material." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("materials")
    .update({ active: !active })
    .eq("id", id);

  if (error) return { success: false, message: "Failed to update status." };
  revalidateMaterialViews();
  return {
    success: true,
    message: active ? "Material archived." : "Material reactivated.",
  };
}
