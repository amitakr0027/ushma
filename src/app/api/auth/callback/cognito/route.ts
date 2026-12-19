import { randomUUID } from "node:crypto";
import * as oidc from "openid-client";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getOidcConfiguration, oauthSettings, setCsrfCookie, storeTokenCookies } from "@/lib/auth/server-auth";
import { completeOAuthCallback } from "@/lib/auth/oauth-callback";
import { readOAuthTransactionCookies } from "@/lib/auth/session-runtime";

export async function GET(request: Request) {
  const settings = (() => { try { return oauthSettings(); } catch { return null; } })();
  if (!settings) return NextResponse.json({ code: "INTERNAL_ERROR", message: "Cognito authentication is not configured.", requestId: randomUUID() }, { status: 503 });
  const jar = await cookies();
  const completed = await completeOAuthCallback({
    store: jar,
    transaction: readOAuthTransactionCookies(jar),
    requestUrl: request.url,
    redirectUri: settings.redirectUri,
    exchange: async (callbackUrl, checks) => {
    const config = await getOidcConfiguration(settings);
    return oidc.authorizationCodeGrant(config, callbackUrl, checks);
    },
    replaceSession: (tokens) => {
      storeTokenCookies(jar, tokens);
      setCsrfCookie(jar, oidc.randomState());
    },
  });
  if (completed) {
    return NextResponse.redirect(new URL("/dashboard", settings.appOrigin));
  }
  return NextResponse.json({ code: "AUTHENTICATION_REQUIRED", message: "Cognito sign-in could not be completed.", requestId: randomUUID() }, { status: 401 });
}
