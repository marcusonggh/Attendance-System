"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Loader2, Mail, MessageCircle, Link2 } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { createInvoiceShareLink } from "./share";

// The share link is fetched on demand (first tap creates it) so a link is
// only ever created for invoices the teacher actually sends.
export function ShareInvoiceButton({
  studentId,
  yearMonth,
  studentName,
  monthLabel,
  amountOwed,
  contact,
}: {
  studentId: string;
  yearMonth: string;
  studentName: string;
  monthLabel: string;
  amountOwed: number;
  contact: string | null;
}) {
  const [pending, setPending] = useState(false);
  const { push } = useToast();

  // Invoice month "2027-01" → due on the 1st of that month ("1 January 2027").
  // The teacher sends the invoice ~a week earlier, but the due date itself is
  // always the 1st of the billed month.
  const dueLabel = format(parseISO(`${yearMonth}-01`), "d MMMM yyyy");

  // The DuitNow QR itself can't be attached through a wa.me text link, so
  // it lives on the shared invoice page instead (see /share/[token]) — the
  // message just points parents there for the QR.
  const messageTemplate = (shareUrl: string) =>
    `Dear Parent of ${studentName},

Please find the tuition fee statement for ${monthLabel}.
Total amount due: RM${amountOwed.toFixed(2)}

Kindly settle payment by ${dueLabel}. Thank you!

Bank Details:
Public Bank
Account Number: 50700 68733
Name: Lim Xiao Thong
Transfer Reference: ${studentName} ${monthLabel}

When transferring, please include the reference above so your payment can be identified.

The detailed invoice, including the bank QR code, can be viewed here: ${shareUrl}

Should you wish to discontinue the tuition classes, please provide at least one month's advance notice.`;

  const buildWhatsAppHref = (contact: string, shareUrl: string) => {
    // wa.me needs the full international number, no leading zero. Malaysian
    // mobile numbers are normally entered locally (e.g. "012-3456789") —
    // swap the leading 0 for the country code "60" unless already present.
    let digits = contact.replace(/[^\d+]/g, "").replace(/^\+/, "");
    if (digits.startsWith("0")) digits = `60${digits.slice(1)}`;
    if (!digits) return null;
    return `https://wa.me/${digits}?text=${encodeURIComponent(messageTemplate(shareUrl))}`;
  };

  const handleClick = async () => {
    if (pending) return;
    setPending(true);
    const result = await createInvoiceShareLink(studentId, yearMonth);
    setPending(false);
    push(result);
    if (!result.success) return;

    await navigator.clipboard.writeText(result.url).catch(() => {});

    const isEmail = contact?.includes("@") ?? false;
    const href = isEmail
      ? `mailto:${contact}?subject=${encodeURIComponent(
          `Tuition Invoice - ${monthLabel}`,
        )}&body=${encodeURIComponent(messageTemplate(result.url))}`
      : contact
        ? buildWhatsAppHref(contact, result.url)
        : null;

    if (href) {
      // The server round-trip above expires the user-gesture, so Safari/iOS
      // silently blocks window.open as a popup on some devices. Same-tab
      // navigation is never popup-blocked, and the OS still hands wa.me /
      // mailto: off to the right app without leaving this page.
      window.location.href = href;
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      aria-label={
        contact?.includes("@")
          ? "Email parent the invoice"
          : "Message parent the invoice on WhatsApp"
      }
      className="flex h-9 items-center gap-1.5 rounded-md border border-zinc-300 px-3 text-sm text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
    >
      {pending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : contact?.includes("@") ? (
        <Mail className="h-4 w-4" />
      ) : contact ? (
        <MessageCircle className="h-4 w-4" />
      ) : (
        <Link2 className="h-4 w-4" />
      )}
      {contact ? "Send" : "Copy link"}
    </button>
  );
}
