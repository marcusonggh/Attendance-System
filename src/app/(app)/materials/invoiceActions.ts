"use server";

import { revalidatePath } from "next/cache";
import { endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import type {
  ActionResult,
  Material,
  MaterialInvoice,
  StockMovement,
} from "@/lib/types";

export async function finalizeMaterialInvoice(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const studentId = String(formData.get("student_id") ?? "");
  const yearMonth = String(formData.get("year_month") ?? "");

  if (!studentId || !/^\d{4}-\d{2}$/.test(yearMonth)) {
    return { success: false, message: "Missing student or month." };
  }

  const supabase = await createClient();
  const view = await loadMonthIssues(supabase, studentId, yearMonth);
  if (!view) return { success: false, message: "Student not found." };

  if (view.lines.length === 0) {
    return { success: false, message: "No materials issued this month." };
  }

  const { data: existing } = await supabase
    .from("material_invoices")
    .select("id")
    .eq("student_id", studentId)
    .eq("year_month", yearMonth)
    .maybeSingle();

  const payload = {
    items_count: view.lines.length,
    amount_owed: view.amountOwed,
  };

  const { error } = existing
    ? await supabase
        .from("material_invoices")
        .update(payload)
        .eq("id", existing.id)
    : await supabase.from("material_invoices").insert({
        student_id: studentId,
        year_month: yearMonth,
        ...payload,
        status: "unpaid",
      });

  if (error) return { success: false, message: "Failed to finalize invoice." };

  revalidatePath("/invoices");
  revalidatePath("/materials");
  revalidatePath("/dashboard");
  return { success: true, message: "Material invoice finalized." };
}

export async function toggleMaterialInvoicePaid(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id) return { success: false, message: "Missing invoice." };

  const newStatus = status === "paid" ? "unpaid" : "paid";

  const supabase = await createClient();
  const { error } = await supabase
    .from("material_invoices")
    .update({
      status: newStatus,
      paid_at: newStatus === "paid" ? new Date().toISOString() : null,
    })
    .eq("id", id);

  if (error) return { success: false, message: "Failed to update payment status." };

  revalidatePath("/invoices");
  return {
    success: true,
    message: newStatus === "paid" ? "Marked as paid." : "Marked as unpaid.",
  };
}

export async function deleteMaterialInvoiceWithUndo(
  id: string,
): Promise<
  | { success: true; message: string; snapshot: MaterialInvoice }
  | { success: false; message: string }
> {
  if (!id) return { success: false, message: "Missing invoice." };

  const supabase = await createClient();
  const { data: invoice } = await supabase
    .from("material_invoices")
    .select("*")
    .eq("id", id)
    .single();

  if (!invoice) return { success: false, message: "Invoice not found." };

  const { error } = await supabase.from("material_invoices").delete().eq("id", id);
  if (error) return { success: false, message: "Failed to delete invoice." };

  revalidatePath("/invoices");
  return { success: true, message: "Invoice deleted.", snapshot: invoice };
}

export async function restoreMaterialInvoice(
  snapshot: MaterialInvoice,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("material_invoices").insert(snapshot);
  if (error) return { success: false, message: "Failed to restore invoice." };
  revalidatePath("/invoices");
  return { success: true, message: "Invoice restored." };
}

export async function finalizeAllMaterialInvoices(
  yearMonth: string,
): Promise<ActionResult> {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
    return { success: false, message: "Invalid month." };
  }

  const supabase = await createClient();
  const monthStart = startOfMonth(parseISO(`${yearMonth}-01`));
  const monthStartStr = format(monthStart, "yyyy-MM-dd");
  const monthEndStr = format(endOfMonth(monthStart), "yyyy-MM-dd");

  const [{ data: issueRows }, { data: existingInvoices }] = await Promise.all([
    supabase
      .from("stock_movements")
      .select("*")
      .eq("type", "issue")
      .gte("date", monthStartStr)
      .lte("date", monthEndStr),
    supabase
      .from("material_invoices")
      .select("id, student_id")
      .eq("year_month", yearMonth),
  ]);

  const issues = (issueRows ?? []) as StockMovement[];
  const existingByStudent = new Map(
    (existingInvoices ?? []).map((inv) => [
      inv.student_id as string,
      inv.id as string,
    ]),
  );

  // Group that month's issues per student: live amount + item count.
  const byStudent = new Map<string, { amount: number; count: number }>();
  for (const issue of issues) {
    if (!issue.student_id) continue;
    const entry = byStudent.get(issue.student_id) ?? { amount: 0, count: 0 };
    entry.amount +=
      Number(issue.unit_price ?? 0) * issue.quantity;
    entry.count += 1;
    byStudent.set(issue.student_id, entry);
  }

  let total = 0;
  for (const [studentId, { amount, count }] of byStudent) {
    const payload = { items_count: count, amount_owed: amount };
    const existingId = existingByStudent.get(studentId);
    const { error } = existingId
      ? await supabase
          .from("material_invoices")
          .update(payload)
          .eq("id", existingId)
      : await supabase.from("material_invoices").insert({
          student_id: studentId,
          year_month: yearMonth,
          ...payload,
          status: "unpaid",
        });
    if (error) return { success: false, message: "Failed to finalize invoices." };
    total += 1;
  }

  revalidatePath("/invoices");
  revalidatePath("/materials");
  revalidatePath("/dashboard");
  return {
    success: true,
    message:
      total > 0
        ? `Finalized ${total} material invoice${total === 1 ? "" : "s"}.`
        : "No materials issued this month.",
  };
}

export async function markAllMaterialInvoicesPaid(
  yearMonth: string,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("material_invoices")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("year_month", yearMonth)
    .eq("status", "unpaid")
    .select("id");

  if (error) return { success: false, message: "Failed to mark invoices as paid." };

  revalidatePath("/invoices");
  const count = data?.length ?? 0;
  return {
    success: true,
    message: count > 0
      ? `Marked ${count} invoice${count === 1 ? "" : "s"} as paid.`
      : "No unpaid invoices to mark.",
  };
}

// Shared helper: recompute one student's month from live issue movements.
async function loadMonthIssues(
  supabase: Awaited<ReturnType<typeof createClient>>,
  studentId: string,
  yearMonth: string,
) {
  const monthStart = startOfMonth(parseISO(`${yearMonth}-01`));
  const monthStartStr = format(monthStart, "yyyy-MM-dd");
  const monthEndStr = format(endOfMonth(monthStart), "yyyy-MM-dd");

  const [{ data: student }, { data: issueRows }, { data: materialRows }] =
    await Promise.all([
      supabase.from("students").select("id").eq("id", studentId).maybeSingle(),
      supabase
        .from("stock_movements")
        .select("*")
        .eq("type", "issue")
        .eq("student_id", studentId)
        .gte("date", monthStartStr)
        .lte("date", monthEndStr),
      supabase.from("materials").select("id, selling_price"),
    ]);

  if (!student) return null;

  const issues = (issueRows ?? []) as StockMovement[];
  const priceById = new Map(
    ((materialRows ?? []) as Material[]).map((m) => [m.id, Number(m.selling_price)]),
  );

  return {
    lines: issues,
    amountOwed: issues.reduce(
      (sum, i) =>
        sum +
        (i.unit_price !== null
          ? Number(i.unit_price)
          : (priceById.get(i.material_id) ?? 0)) *
          i.quantity,
      0,
    ),
  };
}
