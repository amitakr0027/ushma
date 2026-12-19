import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { refreshSessionAccessToken, oauthSettings } from "@/lib/auth/server-auth";

export async function GET() {
  try {
    const settings = oauthSettings();
    const jar = await cookies();
    const accessToken = await refreshSessionAccessToken(jar, settings);
    return NextResponse.json({ authenticated: Boolean(accessToken) }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ authenticated: false }, { headers: { "cache-control": "no-store" } });
  }
}
