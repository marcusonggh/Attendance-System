"use client";

import { PackagePlus } from "lucide-react";
import { addMaterial } from "./actions";
import { ActionForm } from "@/components/ui/ActionForm";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, inputClass } from "@/components/ui/Field";

// Client wrapper for the add/top-up form so the submit can be confirmed
// before anything is written — materials can't be edited after creation
// (only topped up, archived, or deleted), so a mistaken Add is annoying
// to undo. The parent passes the current catalog; matching here (rather
// than server-side) lets the confirmation say exactly what will happen.
export function AddMaterialForm({
  existingMaterials,
}: {
  existingMaterials: { name: string; quantity: number }[];
}) {
  const confirmSubmit = (formData: FormData): string | null => {
    const name = String(formData.get("name") ?? "").trim();
    const quantity = Number(formData.get("quantity") ?? 0) || 0;
    if (!name) return null; // let required-field validation handle it

    const existing = existingMaterials.find(
      (m) => m.name.toLowerCase() === name.toLowerCase(),
    );

    if (existing) {
      return `Top up "${existing.name}"?\n\nStock: ${existing.quantity} → ${
        existing.quantity + quantity
      } (adding ${quantity}).\nPrices and category will be updated to the values entered.\n\nMaterials can't be edited afterwards — only topped up again or deleted.`;
    }

    return `Add new material "${name}" with ${quantity} unit${
      quantity === 1 ? "" : "s"
    }?\n\nMaterials can't be edited afterwards — only topped up again or deleted.`;
  };

  return (
    <Card>
      <h2 className="mb-1 flex items-center gap-2 font-medium">
        <PackagePlus className="h-4 w-4 text-teal-600" />
        Add or top up material
      </h2>
      <p className="mb-4 text-xs text-zinc-500 dark:text-zinc-400">
        If a material with the same name already exists, this tops up its
        stock (quantity adds on, prices update); otherwise a new material
        is created.
      </p>
      <ActionForm
        action={addMaterial}
        resetOnSuccess
        confirmSubmit={confirmSubmit}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Name" className="col-span-2">
            <input
              name="name"
              required
              placeholder="Mandarin Workbook L3"
              className={inputClass}
            />
          </Field>
          <Field label="Category">
            <input
              name="category"
              placeholder="Book"
              className={inputClass}
            />
          </Field>
          <Field label="Supplier">
            <input
              name="supplier"
              placeholder="Popular Bookstore"
              className={inputClass}
            />
          </Field>
          <Field label="Unit cost (RM)">
            <input
              name="unit_cost"
              type="number"
              step="0.01"
              min="0"
              required
              className={inputClass}
            />
          </Field>
          <Field label="Selling price (RM)">
            <input
              name="selling_price"
              type="number"
              step="0.01"
              min="0"
              required
              className={inputClass}
            />
          </Field>
          <Field label="Stock quantity">
            <input
              name="quantity"
              type="number"
              min="0"
              step="1"
              defaultValue={0}
              className={inputClass}
            />
          </Field>
          <Field label="Postage fee (RM)">
            <input
              name="postage_fee"
              type="number"
              step="0.01"
              min="0"
              defaultValue={0}
              title="Shipping you paid for this purchase — tracked as your cost, never billed to parents"
              className={inputClass}
            />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit">Add material</Button>
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Stock added here is recorded as a purchase movement (with the
          supplier) so the ledger stays reconciled.
        </p>
      </ActionForm>
    </Card>
  );
}
