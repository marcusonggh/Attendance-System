"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "./Button";
import { useToast } from "./ToastProvider";
import { useOnlineStatus } from "./OnlineStatusProvider";
import type { ActionResult } from "@/lib/types";

export function AsyncActionButton<TArgs>({
  action,
  actionArgs,
  children,
  variant,
  size,
  confirmMessage,
}: {
  action: (args: TArgs) => Promise<ActionResult>;
  actionArgs: TArgs;
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  confirmMessage?: string;
}) {
  const [pending, setPending] = useState(false);
  const { push } = useToast();
  const isOnline = useOnlineStatus();
  const router = useRouter();

  const handleClick = async () => {
    if (!isOnline) {
      push({
        success: false,
        message: "You're offline. Try again once you're reconnected.",
      });
      return;
    }
    if (confirmMessage && !window.confirm(confirmMessage)) return;

    setPending(true);
    // 45s watchdog: a server action that never resolves (dropped
    // connection, stalled function) would otherwise spin this button
    // forever. Server actions can't be aborted cleanly, so this only
    // unblocks the UI and warns — the action may still land server-side,
    // so reload before retrying rather than double-submitting.
    let timedOut = false;
    const watchdog = setTimeout(() => {
      timedOut = true;
      setPending(false);
      push({
        success: false,
        message:
          "Taking unusually long — the action may still complete. Reload the page before retrying.",
      });
    }, 45000);
    let result: ActionResult;
    try {
      result = await action(actionArgs);
    } catch {
      result = { success: false, message: "Something went wrong. Reload and check before retrying." };
    } finally {
      clearTimeout(watchdog);
    }
    if (timedOut) return; // the watchdog toast already took over
    setPending(false);
    push(result);
    if (result?.success) router.refresh();
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={pending}
      onClick={handleClick}
    >
      {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </Button>
  );
}
