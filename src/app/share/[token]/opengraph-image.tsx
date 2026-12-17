import { ImageResponse } from "next/og";
import { createClient } from "@supabase/supabase-js";
import { loadInvoiceView } from "@/lib/invoice";
import { format, parseISO } from "date-fns";

// WhatsApp/link previews fall back to the app icons when a route has no
// og:image — which made every shared invoice show a big "Class Tracker"
// logo. This generates a proper per-invoice preview card instead:
// student, month, and amount due, in the app's teal style.
export const alt = "Tuition invoice";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  let heading = "Tuition Invoice";
  let subline = "Monthly tuition fee statement";

  if (/^[A-Za-z0-9_-]{20,}$/.test(token)) {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );
    const { data: share } = await supabase
      .from("invoice_shares")
      .select("student_id, year_month")
      .eq("token", token)
      .maybeSingle();

    const view = share
      ? await loadInvoiceView(supabase, share.student_id, share.year_month)
      : null;

    if (view) {
      const dueDate = format(parseISO(`${view.month}-01`), "d MMMM yyyy");
      heading = `Tuition Invoice · ${view.monthLabel}`;
      subline = `${view.student.name} — RM${view.amountOwed.toFixed(2)} due by ${dueDate}`;
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#ffffff",
          padding: "72px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            fontSize: 28,
            color: "#0d9488",
            fontWeight: 600,
          }}
        >
          <div
            style={{
              width: 16,
              height: 16,
              background: "#0d9488",
              borderRadius: 9999,
            }}
          />
          Class Tracker
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div
            style={{
              fontSize: 64,
              fontWeight: 700,
              color: "#18181b",
              letterSpacing: -1,
            }}
          >
            {heading}
          </div>
          <div style={{ fontSize: 34, color: "#52525b" }}>{subline}</div>
        </div>

        <div
          style={{
            width: "100%",
            height: 8,
            background: "#0d9488",
            borderRadius: 9999,
          }}
        />
      </div>
    ),
    { ...size },
  );
}
