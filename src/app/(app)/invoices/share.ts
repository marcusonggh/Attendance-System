"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createInvoiceShareLink(
  studentId: string,
  yearMonth: string,
): Promise<
  { success: true; message: string; url: string } | { success: false; message: string }
> {
  if (!studentId || !/^\d{4}-\d{2}$/.test(yearMonth)) {
    return { success: false, message: "Invalid student or month." };
  }

  const supabase = await createClient();

  // Token: two random UUIDs joined — ~122 bits of entropy, URL-safe, far
  // beyond brute-force reach. The unique constraint on (student_id,
  // year_month) means re-sharing just overwrites the token for the same
  // invoice, so old links keep working until a new one is issued.
  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;

  const { error } = await supabase
    .from("invoice_shares")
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
