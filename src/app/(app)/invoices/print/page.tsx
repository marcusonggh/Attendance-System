import { createClient } from "@/lib/supabase/server";
import { loadInvoiceView } from "@/lib/invoice";
import { formatDayTime, groupSizeLabel, subjectLabel } from "@/lib/rateCard";
import { Badge } from "@/components/ui/Badge";
import PrintButton from "./PrintButton";

export default async function PrintInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ student?: string; month?: string }>;
}) {
  const { student: studentId, month } = await searchParams;

  if (!studentId || !month) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Missing student or month.
      </p>
    );
  }

  const supabase = await createClient();
  const view = await loadInvoiceView(supabase, studentId, month);

  if (!view) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Student not found.
      </p>
    );
  }

  const { student, monthLabel, breakdown, sessionsAttended, amountOwed, invoice } =
    view;

  return (
    <div className="mx-auto max-w-md space-y-6 print:max-w-none">
      <div className="flex justify-end print:hidden">
        <PrintButton />
      </div>
      <div className="space-y-4 rounded-xl border border-zinc-200 p-6 dark:border-zinc-800 print:border-none">
        <div className="border-t-4 border-teal-600 pt-4">
          <h1 className="text-xl font-semibold">Tuition Invoice</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {monthLabel}
          </p>
        </div>

        <div className="space-y-1 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p>
            <span className="font-medium">Student:</span> {student.name}
          </p>
          {student.parent_contact && (
            <p>
              <span className="font-medium">Parent contact:</span>{" "}
              {student.parent_contact}
            </p>
          )}
        </div>

        <div className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="font-medium">Subjects:</p>
          {breakdown.map(({ enrollment, amount }) => (
            <div key={enrollment.id} className="flex items-center justify-between text-sm">
              <span>
                {groupSizeLabel(enrollment.group_size)} {subjectLabel(enrollment.subject)}{" "}
                ({enrollment.level === "preschool" ? "Preschool" : "Primary"}) ·{" "}
                {formatDayTime(enrollment)}
                {enrollment.location ? ` · ${enrollment.location}` : ""}
              </span>
              <span className="whitespace-nowrap font-medium">
                {`RM${amount.toFixed(2)}`}
              </span>
            </div>
          ))}
          {breakdown.length === 0 && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No active subjects this month.
            </p>
          )}
        </div>

        <div className="space-y-1 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p>
            <span className="font-medium">Sessions attended:</span>{" "}
            {sessionsAttended}
          </p>
          <p className="text-lg font-semibold">
            Amount owed: {`RM${amountOwed.toFixed(2)}`}
          </p>
        </div>

        <div className="border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="flex items-center gap-2">
            <span className="font-medium">Payment status:</span>
            <Badge tone={invoice?.status === "paid" ? "success" : "warning"}>
              {invoice?.status === "paid" ? "Paid" : "Unpaid"}
            </Badge>
          </p>
        </div>
      </div>
    </div>
  );
}
