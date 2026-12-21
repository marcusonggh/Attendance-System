import { format } from "date-fns";
import Link from "next/link";
import { BookOpen, History, PackagePlus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { Material, Student } from "@/lib/types";
import {
  addMaterial,
  purchaseMaterial,
  issueMaterial,
  deleteMaterialWithUndo,
  restoreMaterial,
  toggleMaterialActive,
} from "./actions";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { ActionForm } from "@/components/ui/ActionForm";
import { UndoableDeleteButton } from "@/components/ui/UndoableDeleteButton";
import { Field, inputClass } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";

export default async function MaterialsPage() {
  const supabase = await createClient();

  const [{ data: materialRows }, { data: studentRows }] = await Promise.all([
    supabase.from("materials").select("*").order("name"),
    supabase.from("students").select("id, name, active").order("name"),
  ]);

  const materials = (materialRows ?? []) as Material[];
  const students = (studentRows ?? []) as Student[];

  const inventoryValue = materials
    .filter((m) => m.active)
    .reduce((sum, m) => sum + Number(m.unit_cost) * m.quantity, 0);
  const totalUnits = materials
    .filter((m) => m.active)
    .reduce((sum, m) => sum + m.quantity, 0);
  const lowStock = materials.filter(
    (m) => m.active && m.quantity <= m.low_stock_threshold,
  );

  const today = format(new Date(), "yyyy-MM-dd");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Materials"
        description="Inventory of books and supplies, purchase costs, and issues to students."
        action={
          <Link
            href="/materials/history"
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <History className="h-3.5 w-3.5" />
            Movement history
          </Link>
        }
      />

      <div className="grid grid-cols-3 gap-3 sm:max-w-md">
        <Card>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Inventory value
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
            {`RM${inventoryValue.toFixed(2)}`}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Units in stock
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
            {totalUnits}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Low stock
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
            {lowStock.length}
          </p>
        </Card>
      </div>

      <Card>
        <h2 className="mb-4 flex items-center gap-2 font-medium">
          <PackagePlus className="h-4 w-4 text-teal-600" />
          Add material
        </h2>
        <ActionForm action={addMaterial} resetOnSuccess className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Field label="Name" className="sm:col-span-2">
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
            <Field label="Opening stock">
              <input
                name="quantity"
                type="number"
                min="0"
                step="1"
                defaultValue={0}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="flex items-end gap-3">
            <Field label="Low stock at">
              <input
                name="low_stock_threshold"
                type="number"
                min="0"
                step="1"
                defaultValue={2}
                className={inputClass}
              />
            </Field>
            <Button type="submit">Add</Button>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Opening stock is recorded as a purchase movement (supplier blank,
            note &ldquo;Opening stock&rdquo;) so the ledger stays reconciled.
          </p>
        </ActionForm>
      </Card>

      <div className="space-y-2">
        {materials.map((material) => {
          const isLow = material.quantity <= material.low_stock_threshold;
          return (
            <Card key={material.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-zinc-400" />
                  <div>
                    <p className="font-medium">
                      {material.name}
                      {!material.active && (
                        <span className="ml-2">
                          <Badge tone="neutral">Archived</Badge>
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {material.category || "Uncategorized"} · cost{" "}
                      {`RM${Number(material.unit_cost).toFixed(2)}`} · sell{" "}
                      {`RM${Number(material.selling_price).toFixed(2)}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-semibold tabular-nums">
                    {material.quantity}
                  </span>
                  {isLow && <Badge tone="warning">Low</Badge>}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <ActionForm action={purchaseMaterial} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="material_id" value={material.id} />
                  <input
                    name="quantity"
                    type="number"
                    min="1"
                    step="1"
                    required
                    defaultValue={1}
                    aria-label={`Quantity of ${material.name} to buy`}
                    className={`w-16 ${inputClass}`}
                  />
                  <input
                    name="unit_cost"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    defaultValue={Number(material.unit_cost)}
                    aria-label={`Unit cost of ${material.name}`}
                    className={`w-24 ${inputClass}`}
                  />
                  <input
                    name="date"
                    type="date"
                    defaultValue={today}
                    aria-label="Purchase date"
                    className={inputClass}
                  />
                  <input
                    name="supplier"
                    placeholder="Supplier"
                    aria-label={`Supplier for ${material.name}`}
                    className={inputClass}
                  />
                  <Button type="submit" variant="secondary" size="sm">
                    Buy
                  </Button>
                </ActionForm>
                <UndoableDeleteButton
                  deleteArgs={material.id}
                  onDelete={deleteMaterialWithUndo}
                  onRestore={restoreMaterial}
                  confirmMessage={`Delete ${material.name}? Its movement history goes with it — issued items already billed are unaffected.`}
                  ariaLabel={`Delete ${material.name}`}
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-zinc-300 text-zinc-500 hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-red-800 dark:hover:bg-red-950 dark:hover:text-red-400"
                  icon={<Trash2 className="h-4 w-4" />}
                />
                <ActionForm action={toggleMaterialActive}>
                  <input type="hidden" name="id" value={material.id} />
                  <input type="hidden" name="active" value={String(material.active)} />
                  <Button type="submit" variant="ghost" size="sm">
                    {material.active ? "Archive" : "Reactivate"}
                  </Button>
                </ActionForm>
              </div>
            </Card>
          );
        })}
        {materials.length === 0 && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No materials yet — add your first book above.
          </p>
        )}
      </div>

      {materials.length > 0 && (
        <Card>
          <h2 className="mb-1 font-medium">Issue to student</h2>
          <p className="mb-4 text-xs text-zinc-500 dark:text-zinc-400">
            Stock drops immediately; the charge lands on that student&rsquo;s
            material invoice for the chosen date&rsquo;s month.
          </p>
          <ActionForm action={issueMaterial} resetOnSuccess className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Field label="Material" className="sm:col-span-2">
                <Select name="material_id" required>
                  <option value="">Select material</option>
                  {materials
                    .filter((m) => m.active && m.quantity > 0)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.quantity} in stock)
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Student" className="sm:col-span-2">
                <Select name="student_id" required>
                  <option value="">Select student</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {!s.active ? " (inactive)" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Quantity">
                <input
                  name="quantity"
                  type="number"
                  min="1"
                  step="1"
                  required
                  defaultValue={1}
                  className={inputClass}
                />
              </Field>
              <Field label="Date">
                <input
                  name="date"
                  type="date"
                  defaultValue={today}
                  className={inputClass}
                />
              </Field>
            </div>
            <div className="flex items-end gap-3">
              <Field label="Note" className="flex-1">
                <input
                  name="notes"
                  placeholder="Given during Monday class"
                  className={inputClass}
                />
              </Field>
              <Button type="submit">Issue</Button>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
