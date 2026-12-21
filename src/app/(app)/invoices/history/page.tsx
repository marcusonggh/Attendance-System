import { format, parseISO } from "date-fns";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { Student, Invoice, MaterialInvoice } from "@/lib/types";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";

type StatusFilter = "all" | "paid" | "unpaid";

interface HistoryRow {
  key: string;
  studentId: string;
  name: string;
  yearMonth: string;
  status: "paid" | "unpaid";
  paidAt: string | null;
  // Tuition invoices show sessions attended; material invoices show item count.
  detail: string;
  amount: number;
  kind: "tuition" | "material";
}

export default async function InvoiceHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status: statusParam } = await searchParams;
  const statusFilter: StatusFilter =
    statusParam === "paid" || statusParam === "unpaid" ? statusParam : "all";

  const supabase = await createClient();

  const [{ data: invoiceRows }, { data: materialInvoiceRows }, { data: studentsData }] =
    await Promise.all([
      supabase.from("invoices").select("*").order("year_month", { ascending: false }),
      supabase
        .from("material_invoices")
        .select("*")
        .order("year_month", { ascending: false }),
      supabase.from("students").select("*"),
    ]);

  const students = (studentsData ?? []) as Student[];
  const studentById = new Map(students.map((s) => [s.id, s]));

  function nameFor(studentId: string) {
    return studentById.get(studentId)?.name ?? "Unknown student";
  }

  const tuitionRows: HistoryRow[] = ((invoiceRows ?? []) as Invoice[]).map(
    (invoice) => ({
      key: `tuition-${invoice.id}`,
      studentId: invoice.student_id,
      name: nameFor(invoice.student_id),
      yearMonth: invoice.year_month,
      status: invoice.status,
      paidAt: invoice.paid_at,
      detail: `${invoice.sessions_attended} session${
        invoice.sessions_attended === 1 ? "" : "s"
      }`,
      amount: Number(invoice.amount_owed),
      kind: "tuition",
    }),
  );

  const materialHistoryRows: HistoryRow[] = (
    (materialInvoiceRows ?? []) as MaterialInvoice[]
  ).map((invoice) => ({
    key: `material-${invoice.id}`,
    studentId: invoice.student_id,
    name: nameFor(invoice.student_id),
    yearMonth: invoice.year_month,
    status: invoice.status,
    paidAt: invoice.paid_at,
    detail: `${invoice.items_count} material item${
      invoice.items_count === 1 ? "" : "s"
    }`,
    amount: Number(invoice.amount_owed),
    kind: "material",
  }));

  const invoices = [...tuitionRows, ...materialHistoryRows]
    .filter((inv) => statusFilter === "all" || inv.status === statusFilter)
    .sort((a, b) => {
      if (a.yearMonth !== b.yearMonth) {
        return a.yearMonth < b.yearMonth ? 1 : -1;
      }
      return a.name.localeCompare(b.name);
    });

  const tabs: { key: StatusFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "paid", label: "Paid" },
    { key: "unpaid", label: "Unpaid" },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/invoices"
        className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-400"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to invoices
      </Link>

      <PageHeader
        title="Invoice History"
        description="Every finalized invoice, across all months."
      />

      <div className="inline-flex rounded-md border border-zinc-300 p-0.5 dark:border-zinc-700">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.key === "all" ? "/invoices/history" : `/invoices/history?status=${tab.key}`}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
              tab.key === statusFilter
                ? "bg-teal-600 text-white"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <div className="space-y-2">
        {invoices.map((invoice) => (
          <Card
            key={invoice.key}
            className="flex flex-wrap items-center justify-between gap-4"
          >
            <div className="min-w-40 flex-1">
              <p className="font-medium">
                {invoice.name}
                {invoice.kind === "material" && (
                  <span className="ml-2 align-middle">
                    <Badge tone="accent">Material</Badge>
                  </span>
                )}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {format(parseISO(`${invoice.yearMonth}-01`), "MMMM yyyy")} ·{" "}
                {invoice.detail}
              </p>
            </div>

            <p className="text-lg font-semibold tabular-nums">
              {`RM${invoice.amount.toFixed(2)}`}
            </p>

            <div className="flex items-center gap-2">
              <Badge tone={invoice.status === "paid" ? "success" : "warning"}>
                {invoice.status === "paid" ? "Paid" : "Unpaid"}
              </Badge>
              {invoice.status === "paid" && invoice.paidAt && (
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  on {format(parseISO(invoice.paidAt), "MMM d, yyyy")}
                </span>
              )}
              <a
                href={
                  invoice.kind === "material"
                    ? `/materials/print?student=${invoice.studentId}&month=${invoice.yearMonth}`
                    : `/invoices/print?student=${invoice.studentId}&month=${invoice.yearMonth}`
                }
                target="_blank"
                className="text-xs text-teal-700 underline hover:text-teal-800"
              >
                Print
              </a>
            </div>
          </Card>
        ))}
        {invoices.length === 0 && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No invoices yet.
          </p>
        )}
      </div>
    </div>
  );
}
