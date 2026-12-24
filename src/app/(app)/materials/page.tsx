import { format } from "date-fns";
import Link from "next/link";
import { History, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { Material, StockMovement, Student } from "@/lib/types";
import { stockBreakdown } from "@/lib/stock";
import {
  deleteMaterialWithUndo,
  restoreMaterial,
  toggleMaterialActive,
} from "./actions";
import { AddMaterialForm } from "./AddMaterialForm";
import { MaterialCard } from "./MaterialCard";
import { StudentHoldingCard } from "./StudentHoldingCard";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { ActionForm } from "@/components/ui/ActionForm";
import { UndoableDeleteButton } from "@/components/ui/UndoableDeleteButton";

export default async function MaterialsPage() {
  const supabase = await createClient();

  const [
    { data: materialRows },
    { data: studentRows },
    { data: movementRows },
  ] = await Promise.all([
    supabase.from("materials").select("*").order("name"),
    supabase.from("students").select("id, name, active").order("name"),
    supabase.from("stock_movements").select(
      "id, material_id, type, quantity, unit_cost, unit_price, supplier, student_id, source_movement_id, postage_fee, notes, date, created_at",
    ),
  ]);

  const materials = (materialRows ?? []) as Material[];
  const students = (studentRows ?? []) as Student[];
  const movements = (movementRows ?? []) as StockMovement[];
  const purchases = movements.filter((m) => m.type === "purchase");
  const issues = movements.filter((m) => m.type === "issue");
  const adjustments = movements.filter((m) => m.type === "adjustment");

  // Per-material FIFO breakdown: which purchase batches make up the
  // current stock and their weighted-average cost.
  const breakdownByMaterial = new Map(
    materials.map((m) => [m.id, stockBreakdown(m, purchases, issues, adjustments)]),
  );

  // Total postage paid per material across its purchases, for the card.
  const postageByMaterial = new Map<string, number>();
  for (const p of purchases) {
    postageByMaterial.set(
      p.material_id,
      (postageByMaterial.get(p.material_id) ?? 0) + Number(p.postage_fee ?? 0),
    );
  }

  // Student holdings: every issue ever recorded, aggregated per student
  // and material with the last issue date. Materials renamed since keep
  // grouping under their current name. The roster below includes every
  // student — even those holding nothing — so it doubles as a roster.
  const materialNameById = new Map(materials.map((m) => [m.id, m.name]));
  const holdingsByStudent = new Map<
    string,
    { materialName: string; quantity: number; lastIssued: string }[]
  >();
  for (const issue of issues) {
    if (!issue.student_id) continue;
    const materialName =
      materialNameById.get(issue.material_id) ?? "Deleted material";
    const items = holdingsByStudent.get(issue.student_id) ?? [];
    const item = items.find((i) => i.materialName === materialName);
    if (item) {
      item.quantity += issue.quantity;
      if (issue.date > item.lastIssued) item.lastIssued = issue.date;
    } else {
      items.push({ materialName, quantity: issue.quantity, lastIssued: issue.date });
    }
    holdingsByStudent.set(issue.student_id, items);
  }
  for (const items of holdingsByStudent.values()) {
    items.sort((a, b) => a.materialName.localeCompare(b.materialName));
  }
  const roster = [...students].sort((a, b) => a.name.localeCompare(b.name));

  const issueableMaterials = materials
    .filter((m) => m.active && m.quantity > 0)
    .map((m) => ({ id: m.id, name: m.name, quantity: m.quantity }));

  // Inventory value at the (FIFO) average cost of what's on hand.
  const inventoryValue = materials
    .filter((m) => m.active)
    .reduce(
      (sum, m) =>
        sum + (breakdownByMaterial.get(m.id)?.averageUnitCost ?? 0) * m.quantity,
      0,
    );
  const totalUnits = materials
    .filter((m) => m.active)
    .reduce((sum, m) => sum + m.quantity, 0);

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

      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Card>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Inventory value
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">
            {`RM${inventoryValue.toFixed(2)}`}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
            at average cost
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Units in stock
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">
            {totalUnits}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
            across {materials.filter((m) => m.active).length} material
            {materials.filter((m) => m.active).length === 1 ? "" : "s"}
          </p>
        </Card>
      </div>

      <AddMaterialForm
        existingMaterials={materials.map((m) => ({
          name: m.name,
          quantity: m.quantity,
        }))}
      />

      <div className="space-y-2">
        {materials.map((material) => (
          <MaterialCard
            key={material.id}
            materialId={material.id}
            name={material.name}
            category={material.category}
            quantity={material.quantity}
            sellingPrice={Number(material.selling_price)}
            averageUnitCost={
              breakdownByMaterial.get(material.id)?.averageUnitCost ??
              Number(material.unit_cost)
            }
            totalPostage={postageByMaterial.get(material.id) ?? 0}
            breakdown={breakdownByMaterial.get(material.id) ?? null}
            active={material.active}
          >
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
          </MaterialCard>
        ))}
        {materials.length === 0 && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No materials yet — add your first book above.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="font-medium">Students &amp; holdings</h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          What each student holds, with issue built into their row.
        </p>
        {roster.map((student) => (
          <StudentHoldingCard
            key={student.id}
            studentId={student.id}
            studentName={student.name}
            inactive={!student.active}
            items={holdingsByStudent.get(student.id) ?? []}
            issueableMaterials={issueableMaterials}
            today={today}
          />
        ))}
        {students.length === 0 && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No students yet.
          </p>
        )}
      </div>
    </div>
  );
}
