import { format, parseISO } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { loadMaterialInvoiceView } from "@/lib/materialInvoice";
import { Badge } from "@/components/ui/Badge";
import PrintButton from "../../invoices/print/PrintButton";

export const metadata = {
  title: "Material Invoice",
};

export default async function PrintMaterialInvoicePage({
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
  const view = await loadMaterialInvoiceView(supabase, studentId, month);

  if (!view) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Student not found.
      </p>
    );
  }

  const { student, monthLabel, lines, amountOwed, invoice } = view;

  return (
    <div className="mx-auto max-w-md space-y-6 print:max-w-none">
      <div className="flex justify-end print:hidden">
        <PrintButton />
      </div>
      <div className="space-y-4 rounded-xl border border-zinc-200 p-6 dark:border-zinc-800 print:border-none">
        <div className="border-t-4 border-teal-600 pt-4">
          <h1 className="text-xl font-semibold">Material Invoice</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{monthLabel}</p>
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
          <p className="font-medium">Materials:</p>
          {lines.map(({ movement, materialName, amount }) => (
            <div
              key={movement.id}
              className="flex items-baseline justify-between gap-4 text-sm"
            >
              <span>
                {materialName} × {movement.quantity}
                {movement.notes ? ` · ${movement.notes}` : ""}
                <span className="text-zinc-500 dark:text-zinc-400">
                  {" "}
                  ({format(parseISO(movement.date), "d MMM")})
                </span>
              </span>
              <span className="whitespace-nowrap font-medium tabular-nums">
                {`RM${amount.toFixed(2)}`}
              </span>
            </div>
          ))}
          {lines.length === 0 && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No materials issued this month.
            </p>
          )}
        </div>

        <div className="space-y-1 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="text-lg font-semibold">
            Amount owed: {`RM${amountOwed.toFixed(2)}`}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {lines.length} item{lines.length === 1 ? "" : "s"} issued.
          </p>
        </div>

        <div className="space-y-1 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="font-medium">Payment details</p>
          <div className="text-sm">
            <p>Public Bank</p>
            <p>
              <span className="text-zinc-500 dark:text-zinc-400">
                Account Number:
              </span>{" "}
              50700 68733
            </p>
            <p>
              <span className="text-zinc-500 dark:text-zinc-400">Name:</span>{" "}
              Lim Xiao Thong
            </p>
            <p className="pt-1 font-medium">
              <span className="text-zinc-500 dark:text-zinc-400">
                Transfer reference:
              </span>{" "}
              {student.name} {monthLabel}
            </p>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            When transferring, please include the reference above so your
            payment can be identified.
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
