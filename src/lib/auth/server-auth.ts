import "server-only";

import * as oidc from "openid-client";
import { loadOAuthSettings, validateCognitoMetadata, type OAuthEnvironment } from "@/lib/auth/oauth-settings";
import { refreshSessionAccessToken as refreshSession, type CookieStore } from "@/lib/auth/session-runtime";

export type { CookieStore } from "@/lib/auth/session-runtime";
export type { OAuthSettings } from "@/lib/auth/oauth-settings";
export { clearAuthCookies, cookieOptions, setCsrfCookie, storeTokenCookies } from "@/lib/auth/session-runtime";

let discovered: Promise<oidc.Configuration> | undefined;

export function oauthSettings() {
  return loadOAuthSettings(process.env as OAuthEnvironment);
}

export function getOidcConfiguration(settings = oauthSettings()): Promise<oidc.Configuration> {
  discovered ??= oidc.discovery(
    settings.issuer,
    settings.clientId,
    settings.clientSecret,
    oidc.ClientSecretBasic(settings.clientSecret),
  ).then((config) => {
    const metadata = config.serverMetadata();
    validateCognitoMetadata(settings, metadata, config.serverMetadata().code_challenge_methods_supported?.includes("S256") ?? false);
    return config;
  }).catch((error: unknown) => {
    discovered = undefined;
    throw error;
  });
  return discovered;
}

export function beginPkceAuthorization(config: oidc.Configuration, settings: ReturnType<typeof oauthSettings>) {
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  return oidc.calculatePKCECodeChallenge(codeVerifier).then((codeChallenge) => ({
    url: oidc.buildAuthorizationUrl(config, {
      client_id: settings.clientId,
      redirect_uri: settings.redirectUri,
      response_type: "code",
      scope: "openid email ushma-api/read ushma-api/write",
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      state,
      nonce,
    }),
    codeVerifier,
    state,
    nonce,
  }));
}

export function refreshSessionAccessToken(store: CookieStore, settings = oauthSettings()): Promise<string | null> {
  return refreshSession(store, async (refreshToken) => {
    const tokens = await oidc.refreshTokenGrant(await getOidcConfiguration(settings), refreshToken);
    return {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_in: tokens.expires_in,
    };
  });
}

export async function revokeSessionRefreshToken(store: CookieStore, settings = oauthSettings()): Promise<void> {
  const refreshToken = store.get("ushma_refresh")?.value;
  if (!refreshToken || new TextEncoder().encode(refreshToken).byteLength > 3600) return;
  try {
    await oidc.tokenRevocation(await getOidcConfiguration(settings), refreshToken);
  } catch {
    // Local credentials are still cleared after a validated sign-out.
  }
}
