import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { oauthSettings, revokeSessionRefreshToken } from "@/lib/auth/server-auth";
import { CSRF_COOKIE } from "@/lib/auth/session-contract";
import { clearSessionAfterValidatedSignOut } from "@/lib/auth/session-runtime";

export async function POST(request: Request) {
  try {
    const settings = oauthSettings();
    const jar = await cookies();
    const cleared = await clearSessionAfterValidatedSignOut({
      store: jar,
      origin: request.headers.get("origin"),
      expectedOrigin: settings.appOrigin,
      csrfCookie: jar.get(CSRF_COOKIE)?.value,
      csrfHeader: request.headers.get("x-csrf-token"),
      revokeRefreshToken: () => revokeSessionRefreshToken(jar, settings),
    });
    if (!cleared) {
      return NextResponse.json({ code: "PERMISSION_DENIED", message: "The request origin could not be verified.", requestId: randomUUID() }, { status: 403 });
    }
    const logout = new URL("/logout", settings.hostedUiOrigin);
    logout.searchParams.set("client_id", settings.clientId);
    logout.searchParams.set("logout_uri", settings.logoutUri);
    return NextResponse.json({ logoutUrl: logout.href }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ code: "INTERNAL_ERROR", message: "Sign-out is not configured.", requestId: randomUUID() }, { status: 503 });
  }
}
