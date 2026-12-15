import "server-only";
import { endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { createClient as createCookieClient } from "@/lib/supabase/server";
import { getEffectiveRate, overlapsMonth } from "@/lib/rateCard";
import type {
  ClassSession,
  Enrollment,
  Invoice,
  RateCard,
  Student,
  StudentRate,
} from "@/lib/types";

type SupabaseClient = Awaited<ReturnType<typeof createCookieClient>>;

export interface InvoiceView {
  student: Student;
  month: string;
  monthLabel: string;
  breakdown: { enrollment: Enrollment; amount: number }[];
  sessionsAttended: number;
  amountOwed: number;
  invoice: Invoice | null;
}

// Caller supplies the client: the app pages pass the cookie client
// (authenticated), the public share page passes a service-role client
// (RLS bypass). Both use the same query + math so numbers always agree.
export async function loadInvoiceView(
  supabase: SupabaseClient,
  studentId: string,
  yearMonth: string,
): Promise<InvoiceView | null> {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return null;

  const monthStartDate = startOfMonth(parseISO(`${yearMonth}-01`));
  const monthStart = format(monthStartDate, "yyyy-MM-dd");
  const monthEnd = format(endOfMonth(monthStartDate), "yyyy-MM-dd");

  const [
    { data: studentData },
    { data: enrollmentData },
    { data: invoiceData },
    { data: rateData },
    { data: studentRateData },
  ] = await Promise.all([
    supabase.from("students").select("*").eq("id", studentId).maybeSingle(),
    supabase.from("enrollments").select("*").eq("student_id", studentId),
    supabase
      .from("invoices")
      .select("*")
      .eq("student_id", studentId)
      .eq("year_month", yearMonth)
      .maybeSingle(),
    supabase.from("rate_card").select("*"),
    supabase.from("student_rates").select("*"),
  ]);

  const student = studentData as Student | null;
  if (!student) return null;

  const enrollments = (enrollmentData ?? []) as Enrollment[];
  const rateCard = (rateData ?? []) as RateCard[];
  const studentRates = (studentRateData ?? []) as StudentRate[];

  const relevant = enrollments.filter((e) =>
    overlapsMonth(e, monthStart, monthEnd),
  );
  const activeRelevant = relevant.filter((e) => e.active);

  const { data: sessionRows } = await supabase
    .from("sessions")
    .select("*")
    .eq("status", "present")
    .gte("date", monthStart)
    .lte("date", monthEnd);
  const sessions = (sessionRows ?? []) as ClassSession[];
  const liveSessionsAttended = sessions.filter((s) =>
    relevant.some((e) => e.id === s.enrollment_id),
  ).length;

  const liveBreakdown = activeRelevant.map((e) => ({
    enrollment: e,
    amount: getEffectiveRate(studentRates, rateCard, e),
  }));
  const liveAmountOwed = liveBreakdown.reduce((sum, b) => sum + b.amount, 0);

  const invoice = invoiceData as Invoice | null;

  // Same display rule as the invoices page: a finalized snapshot wins for
  // the headline numbers, live math is the fallback when unfinalized.
  const breakdown = liveBreakdown;
  const sessionsAttended = invoice
    ? invoice.sessions_attended
    : liveSessionsAttended;
  const amountOwed = invoice ? Number(invoice.amount_owed) : liveAmountOwed;

  return {
    student,
    month: yearMonth,
    monthLabel: format(monthStartDate, "MMMM yyyy"),
    breakdown,
    sessionsAttended,
    amountOwed,
    invoice,
  };
}
