"use client";

import { useState } from "react";
import { BookOpen, ChevronDown, Layers, Pencil, Settings2, X } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ActionForm } from "@/components/ui/ActionForm";
import { Card } from "@/components/ui/Card";
import type { MaterialStockBreakdown, PurchaseBatch } from "@/lib/stock";
import {
  adjustStocktake,
  updateMaterialDetails,
  updateMovementPostage,
  updateMovementSupplier,
} from "./actions";

// One stat cell: small label on top, value under it. Used for the
// price/supplier row so every card presents the same three facts in the
// same aligned positions instead of a single crammed text line.
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
        {label}
      </p>
      <p className="truncate text-sm font-medium text-zinc-700 dark:text-zinc-200">
        {value}
      </p>
    </div>
  );
}

// Shared cancel control for every inline editor: closes the editor
// without submitting — nothing is written to the database.
function CancelIconButton({ onCancel }: { onCancel: () => void }) {
  return (
    <button
      type="button"
      onClick={onCancel}
      title="Cancel"
      aria-label="Cancel editing"
      className="flex h-7 w-7 flex-none items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
    >
      <X className="h-4 w-4" />
    </button>
  );
}

// Inline stocktake editor for one batch row (source_movement_id set) or
// for a material's main count (no source — only used when the material
// has no batches). Saving records an adjustment movement; cancel just
// closes the editor, nothing is written.
function StocktakeEditor({
  materialId,
  sourceMovementId,
  current,
  size = "sm",
  onDone,
}: {
  materialId: string;
  sourceMovementId?: string;
  current: number;
  size?: "sm" | "lg";
  onDone: () => void;
}) {
  return (
    <ActionForm
      action={adjustStocktake}
      resetOnSuccess
      className="flex flex-wrap items-center justify-end gap-2"
      onResult={(result) => {
        if (result?.success) onDone();
      }}
    >
      <CancelIconButton onCancel={onDone} />
      <input type="hidden" name="material_id" value={materialId} />
      {sourceMovementId && (
        <input type="hidden" name="source_movement_id" value={sourceMovementId} />
      )}
      <input
        name="counted_quantity"
        type="number"
        min="0"
        step="1"
        required
        defaultValue={current}
        aria-label="Counted quantity"
        autoFocus
        className={`rounded-md border border-teal-600 bg-transparent px-2 text-right font-semibold tabular-nums shadow-sm focus:outline-2 focus:outline-offset-1 focus:outline-teal-600/40 ${
          size === "lg" ? "w-20 py-1 text-xl" : "w-16 py-1 text-sm"
        }`}
      />
      <input
        name="notes"
        placeholder="Why? (optional)"
        aria-label="Adjustment note"
        className="w-32 rounded-md border border-zinc-300 bg-transparent px-2.5 py-1 text-xs shadow-sm dark:border-zinc-700"
      />
      <Button type="submit" size="sm">
        Save
      </Button>
    </ActionForm>
  );
}

export function MaterialCard({
  materialId,
  name,
  category,
  quantity,
  sellingPrice,
  averageUnitCost,
  totalPostage,
  breakdown,
  active,
  children,
}: {
  materialId: string;
  name: string;
  category: string;
  quantity: number;
  sellingPrice: number;
  averageUnitCost: number;
  // Postage paid across this material's purchases (the teacher's cost,
  // tracked but never part of unit cost or billed amounts).
  totalPostage: number;
  breakdown: MaterialStockBreakdown | null;
  active: boolean;
  // Card actions (delete/archive) rendered by the server page — the
  // card layout stays here so the toggle lives in one place.
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [editingTotal, setEditingTotal] = useState(false);
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [editingPostageId, setEditingPostageId] = useState<string | null>(null);
  const batches = breakdown?.batches ?? [];
  const latestSupplier = batches.at(-1)?.supplier;

  function BatchRow({ b }: { b: PurchaseBatch }) {
    const editing = editingBatchId === b.id;
    const editingSupplier = editingSupplierId === b.id;
    return editing ? (
      <div className="space-y-2 py-0.5">
        <StocktakeEditor
          materialId={materialId}
          sourceMovementId={b.id}
          current={b.remaining}
          onDone={() => setEditingBatchId(null)}
        />
      </div>
    ) : (
      <div className="py-0.5">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate text-zinc-600 dark:text-zinc-300">
            {format(parseISO(b.date), "d MMM yyyy")} ·{" "}
            <span className="font-medium tabular-nums">{b.remaining}</span>/
            {b.quantity} left
          </span>
          <span className="flex flex-none items-center gap-1.5">
            <span className="font-medium tabular-nums">
              {`RM${b.unitCost.toFixed(2)}`}
            </span>
            <button
              type="button"
              onClick={() => setEditingBatchId(b.id)}
              title="Correct this batch's counted stock"
              aria-label={`Edit stock for batch of ${b.quantity} bought ${b.date}`}
              className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-teal-100 hover:text-teal-700 dark:hover:bg-teal-900/40 dark:hover:text-teal-300"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </span>
        </div>
        {editingSupplier || editingPostageId === b.id ? (
          <div className="mt-1 space-y-1">
            {editingSupplier ? (
              <ActionForm
                action={updateMovementSupplier}
                onResult={(result) => {
                  if (result?.success) setEditingSupplierId(null);
                }}
                className="flex items-center gap-2"
              >
                <input type="hidden" name="movement_id" value={b.id} />
                <input
                  name="supplier"
                  defaultValue={b.supplier ?? ""}
                  placeholder="Supplier"
                  aria-label={`Supplier for batch of ${b.quantity} bought ${b.date}`}
                  className="w-40 rounded-md border border-zinc-300 bg-transparent px-2.5 py-1 text-xs shadow-sm dark:border-zinc-700"
                />
                <Button type="submit" size="sm">
                  Save
                </Button>
                <CancelIconButton onCancel={() => setEditingSupplierId(null)} />
              </ActionForm>
            ) : (
              <ActionForm
                action={updateMovementPostage}
                onResult={(result) => {
                  if (result?.success) setEditingPostageId(null);
                }}
                className="flex items-center gap-2"
              >
                <input type="hidden" name="movement_id" value={b.id} />
                <input
                  name="postage_fee"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={b.postageFee}
                  aria-label={`Postage for batch of ${b.quantity} bought ${b.date}`}
                  className="w-24 rounded-md border border-zinc-300 bg-transparent px-2.5 py-1 text-right text-xs tabular-nums shadow-sm dark:border-zinc-700"
                />
                <Button type="submit" size="sm">
                  Save
                </Button>
                <CancelIconButton onCancel={() => setEditingPostageId(null)} />
              </ActionForm>
            )}
          </div>
        ) : (
          <div className="mt-0.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingSupplierId(b.id)}
              title="Fix the supplier recorded for this purchase"
              className="group flex min-w-0 items-center gap-1 text-xs text-zinc-400 hover:text-teal-700 dark:hover:text-teal-300"
            >
              {b.supplier ? (
                <span className="truncate">{b.supplier}</span>
              ) : (
                <span className="italic">no supplier</span>
              )}
              <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
            <span className="text-zinc-300 dark:text-zinc-600">·</span>
            <button
              type="button"
              onClick={() => setEditingPostageId(b.id)}
              title="Fix the postage fee recorded for this purchase"
              className="group flex flex-none items-center gap-1 text-xs text-zinc-400 hover:text-teal-700 dark:hover:text-teal-300"
            >
              <span className="tabular-nums">
                postage RM{b.postageFee.toFixed(2)}
              </span>
              <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-teal-50 dark:bg-teal-900/30">
            <BookOpen className="h-4.5 w-4.5 text-teal-600 dark:text-teal-400" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium">{name}</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {category || "Uncategorized"}
            </p>
          </div>
        </div>
        <div className="flex flex-none items-center gap-2">
          {!active && <Badge tone="neutral">Archived</Badge>}
          {batches.length > 0 ? (
            // The total is the sum of batch remainings — not directly
            // editable; correct it via the batches below.
            <span className="flex items-baseline gap-1">
              <span className="text-xl font-semibold tabular-nums">{quantity}</span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                in stock
              </span>
            </span>
          ) : editingTotal ? (
            <StocktakeEditor
              materialId={materialId}
              current={quantity}
              size="lg"
              onDone={() => setEditingTotal(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingTotal(true)}
              title="Adjust stock (records a stocktake movement)"
              className="group flex items-baseline gap-1 rounded-md px-1 py-0.5 -mx-1 transition-colors hover:bg-teal-50 dark:hover:bg-teal-900/20"
            >
              <span className="text-xl font-semibold tabular-nums">{quantity}</span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                in stock
              </span>
              <Pencil className="h-3.5 w-3.5 text-zinc-400 opacity-0 transition-opacity group-hover:opacity-100 dark:text-zinc-500" />
            </button>
          )}
        </div>
      </div>

      {editingTotal && (
        <p className="mt-1 text-right text-[11px] text-zinc-400 dark:text-zinc-500">
          Saving records a stocktake adjustment in Movement history.
        </p>
      )}

      <div className="mt-3 grid grid-cols-4 gap-2">
        <Stat label="Avg cost" value={`RM${averageUnitCost.toFixed(2)}`} />
        <Stat label="Sell" value={`RM${sellingPrice.toFixed(2)}`} />
        <Stat label="Postage" value={`RM${totalPostage.toFixed(2)}`} />
        <Stat
          label="Supplier"
          value={latestSupplier || "—"}
        />
      </div>

      {batches.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-3 flex w-full items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-teal-700 transition-colors hover:bg-teal-50 dark:border-zinc-700 dark:text-teal-300 dark:hover:bg-teal-900/20"
        >
          <span className="flex items-center gap-1.5">
            <Layers className="h-4 w-4" />
            {batches.length} purchase batch{batches.length === 1 ? "" : "es"}
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      )}

      {open && batches.length > 0 && (
        <div className="mt-2 space-y-1 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/50">
          {batches.map((b) => (
            <BatchRow key={b.id} b={b} />
          ))}
          <p className="pt-1 text-xs text-zinc-400 dark:text-zinc-500">
            Average cost is the weighted average of the batches above; the
            oldest batches are consumed first when stock is issued. Correct a
            batch&rsquo;s count with the pencil.
          </p>
        </div>
      )}

      {editingDetails && (
        <div className="mt-3 rounded-lg border border-teal-200 bg-teal-50/50 p-3 dark:border-teal-800 dark:bg-teal-900/10">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">Edit details</p>
            <CancelIconButton onCancel={() => setEditingDetails(false)} />
          </div>
          <ActionForm
            action={updateMaterialDetails}
            onResult={(result) => {
              if (result?.success) setEditingDetails(false);
            }}
            className="space-y-3"
          >
            <input type="hidden" name="id" value={materialId} />
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Name
                </span>
                <input
                  name="name"
                  required
                  defaultValue={name}
                  className="w-full rounded-md border border-zinc-300 bg-transparent px-2.5 py-1.5 text-sm shadow-sm focus:border-teal-600 focus:outline-2 focus:outline-offset-1 focus:outline-teal-600/40 dark:border-zinc-700"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Category
                </span>
                <input
                  name="category"
                  defaultValue={category}
                  className="w-full rounded-md border border-zinc-300 bg-transparent px-2.5 py-1.5 text-sm shadow-sm focus:border-teal-600 focus:outline-2 focus:outline-offset-1 focus:outline-teal-600/40 dark:border-zinc-700"
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Selling price (RM) — future issues only; past ones keep
                their recorded price
              </span>
              <input
                name="selling_price"
                type="number"
                step="0.01"
                min="0"
                required
                defaultValue={sellingPrice}
                className="w-28 rounded-md border border-zinc-300 bg-transparent px-2.5 py-1.5 text-sm shadow-sm focus:border-teal-600 focus:outline-2 focus:outline-offset-1 focus:outline-teal-600/40 dark:border-zinc-700"
              />
            </label>
            <div className="flex justify-end">
              <Button type="submit" size="sm">
                Save details
              </Button>
            </div>
          </ActionForm>
          <p className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
            Average cost and stock aren&rsquo;t editable here — correct those
            through a batch stocktake or a top-up so the ledger stays
            reconciled.
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
        {!editingDetails && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setEditingDetails(true)}
            title="Edit name, category, selling price"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Edit
          </Button>
        )}
        {children}
      </div>
    </Card>
  );
}
