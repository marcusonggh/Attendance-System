import { format, parseISO } from "date-fns";
import { createClient } from "@supabase/supabase-js";
import Image from "next/image";
import { loadInvoiceView } from "@/lib/invoice";
import { loadMaterialInvoiceView } from "@/lib/materialInvoice";
import { formatDayTime, groupSizeLabel, subjectLabel } from "@/lib/rateCard";
import { Badge } from "@/components/ui/Badge";

export const metadata = {
  title: "Tuition Invoice",
  description: "Monthly tuition invoice",
};

// Public share page — no login. The token is an unguessable random string
// created by the teacher when sharing; the page reads with the service-role
// key (RLS blocks the anon key on purpose). `force-dynamic` because the
// invoice's status/amount can change after the link is sent.
export const dynamic = "force-dynamic";

const NOT_FOUND = (
  <div className="mx-auto max-w-md px-6 py-16 text-center">
    <p className="text-lg font-medium">Invoice not found</p>
    <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
      This link is invalid or has expired. Please contact your tuition
      teacher for an updated link.
    </p>
  </div>
);

export default async function ShareInvoicePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (!/^[A-Za-z0-9_-]{20,}$/.test(token)) return NOT_FOUND;

  // Service-role client: bypasses RLS, used only in this server component.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  // A token points at either a tuition invoice (invoice_shares) or a
  // material invoice (material_invoice_shares) — both created by the
  // teacher from the app; whichever matches renders here.
  const [{ data: share }, { data: materialShare }] = await Promise.all([
    supabase
      .from("invoice_shares")
      .select("student_id, year_month")
      .eq("token", token)
      .maybeSingle(),
    supabase
      .from("material_invoice_shares")
      .select("student_id, year_month")
      .eq("token", token)
      .maybeSingle(),
  ]);

  if (materialShare) {
    const view = await loadMaterialInvoiceView(
      supabase,
      materialShare.student_id,
      materialShare.year_month,
    );
    if (view) return <MaterialInvoiceBody view={view} />;
  }

  if (!share) return NOT_FOUND;

  const view = await loadInvoiceView(supabase, share.student_id, share.year_month);
  if (!view) return NOT_FOUND;

  // Payment is due on the 1st of the billed month; the invoice is sent
  // about a week beforehand.
  const dueDate = format(parseISO(`${view.month}-01`), "d MMMM yyyy");

  return (
    <div className="mx-auto max-w-md px-6 py-10 print:max-w-none print:py-0">
      <div className="space-y-4 rounded-xl border border-zinc-200 p-6 dark:border-zinc-800 print:border-none">
        <div className="border-t-4 border-teal-600 pt-4">
          <h1 className="text-xl font-semibold">Tuition Invoice</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {view.monthLabel}
          </p>
        </div>

        <div className="space-y-1 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p>
            <span className="font-medium">Student:</span> {view.student.name}
          </p>
        </div>

        <div className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="font-medium">Subjects:</p>
          {view.breakdown.map(({ enrollment, amount }) => (
            <div
              key={enrollment.id}
              className="flex items-baseline justify-between gap-4 text-sm"
            >
              <span className="min-w-0">
                {groupSizeLabel(enrollment.group_size)}{" "}
                {subjectLabel(enrollment.subject)} ·{" "}
                {formatDayTime(enrollment)}
              </span>
              <span className="whitespace-nowrap font-medium tabular-nums">
                RM{amount.toFixed(2)}
              </span>
            </div>
          ))}
          {view.breakdown.length === 0 && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No active subjects this month.
            </p>
          )}
        </div>

        <div className="space-y-1 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="text-lg font-semibold">
            Amount due: RM{view.amountOwed.toFixed(2)}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Kindly settle payment by {dueDate}. Thank you!
          </p>
        </div>

        <div className="space-y-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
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
              {view.student.name} {view.monthLabel}
            </p>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            When transferring, please include the reference above so your
            payment can be identified.
          </p>
          <Image
            src="/duitnow-qr.jpg"
            alt="DuitNow QR code for Public Bank account 50700 68733 (Lim Xiao Thong)"
            width={280}
            height={378}
            className="mx-auto rounded-lg border border-zinc-200 dark:border-zinc-800"
            sizes="280px"
          />
        </div>

        <div className="border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="flex items-center gap-2">
            <span className="font-medium">Payment status:</span>
            <Badge tone={view.invoice?.status === "paid" ? "success" : "warning"}>
              {view.invoice?.status === "paid" ? "Paid" : "Unpaid"}
            </Badge>
          </p>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-zinc-400 print:hidden">
        Generated by Class Tracker · {view.monthLabel}
      </p>
    </div>
  );
}

// Rendered when the token belongs to a material invoice. Same layout and
// payment details as the tuition invoice body, with materials as the lines.
function MaterialInvoiceBody({
  view,
}: {
  view: NonNullable<Awaited<ReturnType<typeof loadMaterialInvoiceView>>>;
}) {
  const dueDate = format(parseISO(`${view.month}-01`), "d MMMM yyyy");

  return (
    <div className="mx-auto max-w-md px-6 py-10 print:max-w-none print:py-0">
      <div className="space-y-4 rounded-xl border border-zinc-200 p-6 dark:border-zinc-800 print:border-none">
        <div className="border-t-4 border-teal-600 pt-4">
          <h1 className="text-xl font-semibold">Material Invoice</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {view.monthLabel}
          </p>
        </div>

        <div className="space-y-1 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p>
            <span className="font-medium">Student:</span> {view.student.name}
          </p>
        </div>

        <div className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="font-medium">Materials:</p>
          {view.lines.map(({ movement, materialName, amount }) => (
            <div
              key={movement.id}
              className="flex items-baseline justify-between gap-4 text-sm"
            >
              <span className="min-w-0">
                {materialName} × {movement.quantity}
                {movement.notes ? ` · ${movement.notes}` : ""}
                <span className="text-zinc-500 dark:text-zinc-400">
                  {" "}
                  ({format(parseISO(movement.date), "d MMM")})
                </span>
              </span>
              <span className="whitespace-nowrap font-medium tabular-nums">
                RM{amount.toFixed(2)}
              </span>
            </div>
          ))}
          {view.lines.length === 0 && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No materials issued this month.
            </p>
          )}
        </div>

        <div className="space-y-1 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="text-lg font-semibold">
            Amount due: RM{view.amountOwed.toFixed(2)}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Kindly settle payment by {dueDate}. Thank you!
          </p>
        </div>

        <div className="space-y-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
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
              {view.student.name} {view.monthLabel}
            </p>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            When transferring, please include the reference above so your
            payment can be identified.
          </p>
          <Image
            src="/duitnow-qr.jpg"
            alt="DuitNow QR code for Public Bank account 50700 68733 (Lim Xiao Thong)"
            width={280}
            height={378}
            className="mx-auto rounded-lg border border-zinc-200 dark:border-zinc-800"
            sizes="280px"
          />
        </div>

        <div className="border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <p className="flex items-center gap-2">
            <span className="font-medium">Payment status:</span>
            <Badge tone={view.invoice?.status === "paid" ? "success" : "warning"}>
              {view.invoice?.status === "paid" ? "Paid" : "Unpaid"}
            </Badge>
          </p>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-zinc-400 print:hidden">
        Generated by Class Tracker · {view.monthLabel}
      </p>
    </div>
  );
}
