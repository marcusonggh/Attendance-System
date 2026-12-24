import { format, parseISO } from "date-fns";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { Material, StockMovement, Student } from "@/lib/types";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";

export default async function MaterialHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { month: monthParam } = await searchParams;
  const supabase = await createClient();

  const [{ data: movementRows }, { data: materialRows }, { data: studentRows }] =
    await Promise.all([
      supabase.from("stock_movements").select("*").order("date", { ascending: false }),
      supabase.from("materials").select("*"),
      supabase.from("students").select("id, name"),
    ]);

  const movements = (movementRows ?? []) as StockMovement[];
  const materials = (materialRows ?? []) as Material[];
  const students = (studentRows ?? []) as Student[];
  const materialById = new Map(materials.map((m) => [m.id, m.name]));
  const studentById = new Map(students.map((s) => [s.id, s.name]));

  // Purchases in a month are the "cost invested" for that month.
  const yearMonthSet = new Set(movements.map((m) => m.date.slice(0, 7)));
  const monthOptions = Array.from(yearMonthSet).sort().reverse();
  const monthFilter = monthParam === "all" || !monthParam ? null : monthParam;

  const visible = movements.filter(
    (m) => !monthFilter || m.date.slice(0, 7) === monthFilter,
  );

  const purchases = visible.filter((m) => m.type === "purchase");
  const issues = visible.filter((m) => m.type === "issue");
  // Invested = item cost + postage (both are money the teacher spent;
  // postage is never part of the item's unit cost or billed to parents).
  const monthInvested = purchases.reduce(
    (sum, m) => sum + Number(m.unit_cost) * m.quantity + Number(m.postage_fee ?? 0),
    0,
  );
  const monthPostage = purchases.reduce(
    (sum, m) => sum + Number(m.postage_fee ?? 0),
    0,
  );
  const monthBilled = issues.reduce(
    (sum, m) => sum + Number(m.unit_price ?? 0) * m.quantity,
    0,
  );

  return (
    <div className="space-y-6">
      <Link
        href="/materials"
        className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-400"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to materials
      </Link>

      <PageHeader
        title="Material Movements"
        description="Every purchase (money invested) and issue (billed to a student)."
      />

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/materials/history"
          className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors ${
            !monthFilter
              ? "border-teal-600 bg-teal-600 text-white"
              : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          }`}
        >
          All time
        </Link>
        {monthOptions.map((m) => (
          <Link
            key={m}
            href={`/materials/history?month=${m}`}
            className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors ${
              monthFilter === m
                ? "border-teal-600 bg-teal-600 text-white"
                : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            }`}
          >
            {format(parseISO(`${m}-01`), "MMM yyyy")}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
        <Card>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {monthFilter
              ? `${format(parseISO(`${monthFilter}-01`), "MMMM yyyy")} invested`
              : "Total invested"}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
            {`RM${monthInvested.toFixed(2)}`}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Postage included
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-amber-600 sm:text-xl dark:text-amber-400">
            {`RM${monthPostage.toFixed(2)}`}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {monthFilter ? "Billed to parents" : "Total billed"}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
            {`RM${monthBilled.toFixed(2)}`}
          </p>
        </Card>
      </div>

      <div className="space-y-2">
        {visible.map((movement) => {
          const materialName = materialById.get(movement.material_id) ?? "Deleted material";
          const studentName = movement.student_id
            ? (studentById.get(movement.student_id) ?? "Unknown student")
            : null;
          const isPurchase = movement.type === "purchase";
          const isAdjustment = movement.type === "adjustment";
          const delta = movement.quantity;
          const postage = isPurchase ? Number(movement.postage_fee ?? 0) : 0;
          const amount = isPurchase
            ? Number(movement.unit_cost) * movement.quantity + postage
            : isAdjustment
              ? Number(movement.unit_cost) * delta
              : Number(movement.unit_price ?? 0) * movement.quantity;
          return (
            <Card
              key={movement.id}
              className="flex items-center justify-between gap-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg text-xs font-semibold ${
                    isPurchase
                      ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                      : "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300"
                  }`}
                  title={isPurchase ? "Purchase" : isAdjustment ? "Adjustment" : "Issue"}
                >
                  {isPurchase ? "−" : "+"}
                </span>
                <div className="min-w-0">
                  <p className="font-medium">
                    {isAdjustment
                      ? `${delta > 0 ? "+" : ""}${delta} × ${materialName}`
                      : `${movement.quantity} × ${materialName}`}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {format(parseISO(movement.date), "d MMM yyyy")}
                    {isPurchase && movement.supplier
                      ? ` · ${movement.supplier}`
                      : ""}
                    {isPurchase && postage > 0
                      ? ` · postage RM${postage.toFixed(2)}`
                      : ""}
                    {!isPurchase && !isAdjustment && studentName
                      ? ` · to ${studentName}`
                      : ""}
                    {movement.notes ? ` · ${movement.notes}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex flex-none items-center gap-2.5">
                <Badge tone={isPurchase ? "accent" : "neutral"}>
                  {isPurchase ? "Purchase" : isAdjustment ? "Adjustment" : "Issue"}
                </Badge>
                <p
                  className={`w-20 text-right text-sm font-semibold tabular-nums ${
                    isPurchase
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-teal-700 dark:text-teal-300"
                  }`}
                >
                  RM{amount.toFixed(2)}
                </p>
              </div>
            </Card>
          );
        })}
        {visible.length === 0 && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No movements yet.
          </p>
        )}
      </div>
    </div>
  );
}
