"use client";

import { useState } from "react";
import { BookOpen, ChevronDown, Layers } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { MaterialStockBreakdown } from "@/lib/stock";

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

export function MaterialCard({
  name,
  category,
  quantity,
  sellingPrice,
  averageUnitCost,
  breakdown,
  active,
  children,
}: {
  name: string;
  category: string;
  quantity: number;
  sellingPrice: number;
  averageUnitCost: number;
  breakdown: MaterialStockBreakdown | null;
  active: boolean;
  // Card actions (delete/archive) rendered by the server page — the
  // card layout stays here so the toggle lives in one place.
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const batches = breakdown?.batches ?? [];
  const latestSupplier = batches.at(-1)?.supplier;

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
          <span className="flex items-baseline gap-1">
            <span className="text-xl font-semibold tabular-nums">{quantity}</span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              in stock
            </span>
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Avg cost" value={`RM${averageUnitCost.toFixed(2)}`} />
        <Stat label="Sell" value={`RM${sellingPrice.toFixed(2)}`} />
        <Stat
          label="Supplier"
          value={latestSupplier || "—"}
        />
      </div>

      {batches.length > 1 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-3 flex w-full items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-teal-700 transition-colors hover:bg-teal-50 dark:border-zinc-700 dark:text-teal-300 dark:hover:bg-teal-900/20"
        >
          <span className="flex items-center gap-1.5">
            <Layers className="h-4 w-4" />
            {batches.length} purchase batches
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      )}

      {open && batches.length > 1 && (
        <div className="mt-2 space-y-1 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/50">
          {batches.map((b) => (
            <div
              key={b.id}
              className="flex items-baseline justify-between gap-3 text-sm"
            >
              <span className="min-w-0 truncate text-zinc-600 dark:text-zinc-300">
                {format(parseISO(b.date), "d MMM yyyy")} ·{" "}
                {b.remaining}/{b.quantity} left
              </span>
              <span className="whitespace-nowrap font-medium tabular-nums">
                {`RM${b.unitCost.toFixed(2)}`}
              </span>
            </div>
          ))}
          <p className="pt-1 text-xs text-zinc-400 dark:text-zinc-500">
            Average cost is the weighted average of the batches above; the
            oldest batches are consumed first when stock is issued.
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
        {children}
      </div>
    </Card>
  );
}
