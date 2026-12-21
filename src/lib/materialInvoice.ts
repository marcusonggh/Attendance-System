import "server-only";
import { endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { createClient as createCookieClient } from "@/lib/supabase/server";
import type {
  Material,
  MaterialInvoice,
  StockMovement,
  Student,
} from "@/lib/types";

type SupabaseClient = Awaited<ReturnType<typeof createCookieClient>>;

export interface MaterialInvoiceLine {
  movement: StockMovement;
  materialName: string;
  amount: number;
}

export interface MaterialInvoiceView {
  student: Student;
  month: string;
  monthLabel: string;
  lines: MaterialInvoiceLine[];
  itemsCount: number;
  amountOwed: number;
  invoice: MaterialInvoice | null;
}

// An issue's date decides which month's material invoice it belongs to.
// Movements are dated (not just created_at) so a backdated issue — e.g.
// recording a book given last week — lands in last month's statement.
export function movementYearMonth(movement: Pick<StockMovement, "date">): string {
  return movement.date.slice(0, 7);
}

// Caller supplies the client: app pages pass the cookie client
// (authenticated), the public share page passes a service-role client
// (RLS bypass). Same as loadInvoiceView in src/lib/invoice.ts.
export async function loadMaterialInvoiceView(
  supabase: SupabaseClient,
  studentId: string,
  yearMonth: string,
): Promise<MaterialInvoiceView | null> {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return null;

  const monthStart = startOfMonth(parseISO(`${yearMonth}-01`));
  const monthStartStr = format(monthStart, "yyyy-MM-dd");
  const monthEndStr = format(endOfMonth(monthStart), "yyyy-MM-dd");

  const [
    { data: studentData },
    { data: movementRows },
    { data: materialRows },
    { data: invoiceData },
  ] = await Promise.all([
    supabase.from("students").select("*").eq("id", studentId).maybeSingle(),
    supabase
      .from("stock_movements")
      .select("*")
      .eq("type", "issue")
      .eq("student_id", studentId)
      .gte("date", monthStartStr)
      .lte("date", monthEndStr),
    supabase.from("materials").select("*"),
    supabase
      .from("material_invoices")
      .select("*")
      .eq("student_id", studentId)
      .eq("year_month", yearMonth)
      .maybeSingle(),
  ]);

  const student = studentData as Student | null;
  if (!student) return null;

  const movements = ((movementRows ?? []) as StockMovement[]).filter(
    (m) => movementYearMonth(m) === yearMonth,
  )
  // Oldest first so the statement reads chronologically.
  .sort((a, b) => a.date.localeCompare(b.date));
  const materials = (materialRows ?? []) as Material[];
  const materialById = new Map(materials.map((m) => [m.id, m]));

  const lines: MaterialInvoiceLine[] = movements.map((movement) => {
    const price =
      movement.unit_price ??
      materialById.get(movement.material_id)?.selling_price ??
      0;
    return {
      movement,
      materialName: materialById.get(movement.material_id)?.name ?? "Material",
      amount: price * movement.quantity,
    };
  });

  const liveAmountOwed = lines.reduce((sum, l) => sum + l.amount, 0);
  const invoice = invoiceData as MaterialInvoice | null;

  // Same display rule as tuition invoices: a finalized snapshot wins for
  // the headline numbers, live math is the fallback when unfinalized.
  return {
    student,
    month: yearMonth,
    monthLabel: format(monthStart, "MMMM yyyy"),
    lines,
    itemsCount: invoice ? invoice.items_count : lines.length,
    amountOwed: invoice ? Number(invoice.amount_owed) : liveAmountOwed,
    invoice,
  };
}
