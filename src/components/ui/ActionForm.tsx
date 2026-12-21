"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useToast } from "./ToastProvider";
import { useOnlineStatus } from "./OnlineStatusProvider";
import type { ActionResult } from "@/lib/types";

type Action = (prevState: ActionResult, formData: FormData) => Promise<ActionResult>;

export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  confirmMessage,
  confirmSubmit,
  onResult,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  confirmMessage?: string;
  // Inspect the form data at submit time and return a confirmation
  // message to show (or null to submit without asking). Lets a form
  // tailor the confirmation to what's about to happen.
  confirmSubmit?: (formData: FormData) => string | null;
  onResult?: (result: ActionResult) => void;
}) {
  const [state, formAction] = useActionState<ActionResult, FormData>(
    action,
    undefined,
  );
  const { push } = useToast();
  const isOnline = useOnlineStatus();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const lastHandled = useRef<ActionResult>(undefined);

  // Track submissions in-flight ourselves (useFormStatus only works in a
  // child of the form): count 1 on submit, 0 when a new state arrives.
  const [inFlight, setInFlight] = useState(0);

  useEffect(() => {
    if (state && state !== lastHandled.current) {
      lastHandled.current = state;
      setInFlight(0);
      push(state);
      if (state.success) {
        if (resetOnSuccess) formRef.current?.reset();
        // revalidatePath() alone can leave the client's Router Cache
        // showing a stale page until a hard reload — force it to refetch.
        router.refresh();
      }
      onResult?.(state);
    }
  }, [state, push, resetOnSuccess, onResult, router]);

  // 45s watchdog: a server action whose response is lost (stalled
  // function, dropped connection) leaves the form pending forever —
  // the submit button spins with no feedback. This doesn't abort the
  // action (it may still land server-side); it unblocks the UI and
  // tells the user to reload and check before retrying.
  useEffect(() => {
    if (inFlight === 0) return;
    const timer = setTimeout(() => {
      setInFlight(0);
      push({
        success: false,
        message:
          "Taking unusually long — the action may still have completed. Reload the page and check before retrying.",
      });
    }, 45000);
    return () => clearTimeout(timer);
  }, [inFlight, push]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (!isOnline) {
          e.preventDefault();
          push({
            success: false,
            message: "You're offline. Try again once you're reconnected.",
          });
          return;
        }
        const message =
          confirmSubmit?.(new FormData(e.currentTarget)) ?? confirmMessage;
        if (message && !window.confirm(message)) {
          e.preventDefault();
          return;
        }
        setInFlight((n) => n + 1);
      }}
    >
      {children}
    </form>
  );
}
