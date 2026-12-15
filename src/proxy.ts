import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/session";

export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Run everywhere except static assets and the public /share/ pages —
    // those are token-authenticated instead of login-gated.
    "/((?!_next/static|_next/image|favicon.ico|share/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
