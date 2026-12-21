"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createMaterialInvoiceShareLink(
  studentId: string,
  yearMonth: string,
): Promise<
  { success: true; message: string; url: string } | { success: false; message: string }
> {
  if (!studentId || !/^\d{4}-\d{2}$/.test(yearMonth)) {
    return { success: false, message: "Invalid student or month." };
  }

  const supabase = await createClient();

  // Same token scheme as invoice share links (see invoices/share.ts).
  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;

  const { error } = await supabase
    .from("material_invoice_shares")
    .upsert(
      { token, student_id: studentId, year_month: yearMonth },
      { onConflict: "student_id,year_month" },
    );

  if (error) {
    return { success: false, message: "Failed to create share link." };
  }

  revalidatePath("/invoices");

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "https://attendance-tracker-black-seven.vercel.app";
  return {
    success: true,
    message: "Share link ready — copied to clipboard.",
    url: `${origin}/share/${token}`,
  };
}
