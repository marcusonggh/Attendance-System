"use client";

import { useState } from "react";
import { BookOpen, ChevronDown } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { MaterialStockBreakdown } from "@/lib/stock";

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

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-zinc-400" />
          <div>
            <p className="font-medium">
              {name}
              {!active && (
                <span className="ml-2">
                  <Badge tone="neutral">Archived</Badge>
                </span>
              )}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {category || "Uncategorized"} · avg cost{" "}
              {`RM${averageUnitCost.toFixed(2)}`} · sell{" "}
              {`RM${sellingPrice.toFixed(2)}`}
              {breakdown && breakdown.batches.length > 1 && (
                <button
                  type="button"
                  onClick={() => setOpen((v) => !v)}
                  className="ml-1 inline-flex items-center gap-0.5 rounded text-teal-700 hover:underline dark:text-teal-400"
                  aria-expanded={open}
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
                  />
                  {breakdown.batches.length} batches
                </button>
              )}
            </p>
          </div>
        </div>
        <span className="text-lg font-semibold tabular-nums">{quantity}</span>
      </div>

      {open && breakdown && (
        <div className="mt-3 space-y-1.5 rounded-lg border border-zinc-100 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-800/50">
          {breakdown.batches.map((b) => (
            <div
              key={b.id}
              className="flex items-baseline justify-between gap-3"
            >
              <span className="text-zinc-600 dark:text-zinc-300">
                {format(parseISO(b.date), "d MMM yyyy")} ·{" "}
                {b.remaining}/{b.quantity} left
                {b.supplier ? ` · ${b.supplier}` : ""}
              </span>
              <span className="whitespace-nowrap font-medium tabular-nums">
                {`RM${b.unitCost.toFixed(2)}`}
              </span>
            </div>
          ))}
          <p className="pt-1 text-zinc-500 dark:text-zinc-400">
            Average cost is the weighted average of the batches above; the
            oldest batches are consumed first when stock is issued.
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
        {children}
      </div>
    </Card>
  );
}
