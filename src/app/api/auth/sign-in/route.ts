import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { beginPkceAuthorization, cookieOptions, getOidcConfiguration, oauthSettings } from "@/lib/auth/server-auth";

export async function GET() {
  try {
    const settings = oauthSettings();
    const config = await getOidcConfiguration(settings);
    const transaction = await beginPkceAuthorization(config, settings);
    const jar = await cookies();
    const options = cookieOptions(600, "/api/auth/callback/cognito");
    jar.set("ushma_oauth_state", transaction.state, options);
    jar.set("ushma_oauth_nonce", transaction.nonce, options);
    jar.set("ushma_oauth_verifier", transaction.codeVerifier, options);
    return NextResponse.redirect(transaction.url);
  } catch {
    return NextResponse.json({ code: "INTERNAL_ERROR", message: "Cognito sign-in is not configured.", requestId: randomUUID() }, { status: 503 });
  }
}
