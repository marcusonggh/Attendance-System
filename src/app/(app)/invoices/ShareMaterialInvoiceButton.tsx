"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Loader2, Mail, MessageCircle, Link2 } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { createMaterialInvoiceShareLink } from "../materials/share";

// Material-invoice twin of ShareInvoiceButton — same on-demand link
// creation, WhatsApp/email template, and same-tab navigation (see that
// file for the Safari/iOS popup rationale).
export function ShareMaterialInvoiceButton({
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

  const dueLabel = format(parseISO(`${yearMonth}-01`), "d MMMM yyyy");

  const messageTemplate = (shareUrl: string) =>
    `Dear Parent of ${studentName},

Please find the material fee statement for ${monthLabel}.
Total amount due: RM${amountOwed.toFixed(2)}

Kindly settle payment by ${dueLabel}. Thank you!

Bank Details:
Public Bank
Account Number: 50700 68733
Name: Lim Xiao Thong
Transfer Reference: ${studentName} ${monthLabel}

When transferring, please include the reference above so your payment can be identified.

The detailed invoice, including the bank QR code, can be viewed here: ${shareUrl}`;

  const buildWhatsAppHref = (contact: string, shareUrl: string) => {
    let digits = contact.replace(/[^\d+]/g, "").replace(/^\+/, "");
    if (digits.startsWith("0")) digits = `60${digits.slice(1)}`;
    if (!digits) return null;
    return `https://wa.me/${digits}?text=${encodeURIComponent(messageTemplate(shareUrl))}`;
  };

  const handleClick = async () => {
    if (pending) return;
    setPending(true);
    const result = await createMaterialInvoiceShareLink(studentId, yearMonth);
    setPending(false);
    push(result);
    if (!result.success) return;

    await navigator.clipboard.writeText(result.url).catch(() => {});

    const isEmail = contact?.includes("@") ?? false;
    const href = isEmail
      ? `mailto:${contact}?subject=${encodeURIComponent(
          `Material Invoice - ${monthLabel}`,
        )}&body=${encodeURIComponent(messageTemplate(result.url))}`
      : contact
        ? buildWhatsAppHref(contact, result.url)
        : null;

    if (href) {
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
          ? "Email parent the material invoice"
          : "Message parent the material invoice on WhatsApp"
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
