"use client";

import { useState } from "react";
import { PackagePlus } from "lucide-react";
import { format, parseISO } from "date-fns";
import { issueMaterial } from "./actions";
import { Button } from "@/components/ui/Button";
import { ActionForm } from "@/components/ui/ActionForm";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { inputClass } from "@/components/ui/Field";

export interface HoldingItem {
  materialName: string;
  quantity: number;
  lastIssued: string;
}

// One student card in the holdings section: what they hold, plus an
// inline issue form so giving a book happens right on their row — the
// issue function and the holdings list live in the same card.
export function StudentHoldingCard({
  studentId,
  studentName,
  inactive,
  items,
  issueableMaterials,
  today,
}: {
  studentId: string;
  studentName: string;
  inactive: boolean;
  items: HoldingItem[];
  issueableMaterials: { id: string; name: string; quantity: number }[];
  today: string;
}) {
  const [issuing, setIssuing] = useState(false);
  const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-baseline gap-2 font-medium">
          <span className="truncate">{studentName}</span>
          {inactive && (
            <span className="flex-none text-xs font-normal text-zinc-500 dark:text-zinc-400">
              (inactive)
            </span>
          )}
        </p>
        <span className="flex-none text-xs text-zinc-500 dark:text-zinc-400">
          {totalQty > 0
            ? `${totalQty} unit${totalQty === 1 ? "" : "s"}`
            : "no materials yet"}
        </span>
      </div>

      {items.length > 0 && (
        <div className="mt-2 space-y-1">
          {items.map(({ materialName, quantity, lastIssued }) => (
            <div
              key={materialName}
              className="flex items-baseline justify-between gap-3 text-sm"
            >
              <span className="min-w-0 truncate text-zinc-600 dark:text-zinc-300">
                {quantity} × {materialName}
              </span>
              <span className="flex-none text-xs text-zinc-400 dark:text-zinc-500">
                last issued {format(parseISO(lastIssued), "d MMM yyyy")}
              </span>
            </div>
          ))}
        </div>
      )}

      {issuing ? (
        <ActionForm
          action={issueMaterial}
          resetOnSuccess
          className="mt-3 space-y-3 border-t border-zinc-100 pt-3 dark:border-zinc-800"
          onResult={(result) => {
            if (result?.success) setIssuing(false);
          }}
        >
          <input type="hidden" name="student_id" value={studentId} />
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2">
              <Select name="material_id" required aria-label="Material to issue">
                <option value="">Select material</option>
                {issueableMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.quantity} in stock)
                  </option>
                ))}
              </Select>
            </div>
            <input
              name="quantity"
              type="number"
              min="1"
              step="1"
              required
              defaultValue={1}
              aria-label="Quantity to issue"
              className={inputClass}
            />
            <input
              name="date"
              type="date"
              defaultValue={today}
              aria-label="Issue date"
              className={inputClass}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              name="notes"
              placeholder="Note (optional)"
              aria-label="Issue note"
              className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-transparent px-2.5 py-1.5 text-xs shadow-sm dark:border-zinc-700"
            />
            <Button type="submit" size="sm">
              Issue
            </Button>
            <button
              type="button"
              onClick={() => setIssuing(false)}
              title="Cancel"
              aria-label="Cancel issuing"
              className="flex h-7 w-7 flex-none items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
            >
              ✕
            </button>
          </div>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
            Stock drops immediately; the charge lands on this student&rsquo;s
            material invoice for the chosen date&rsquo;s month.
          </p>
        </ActionForm>
      ) : (
        issueableMaterials.length > 0 && (
          <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setIssuing(true)}
              title="Issue a material to this student"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-teal-700 transition-colors hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-900/20"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              Issue material
            </button>
          </div>
        )
      )}
    </Card>
  );
}
