import type { OAuthTransactionCookies } from "./session-runtime.ts";
import { clearOAuthTransactionCookies, type CookieStore, type SessionTokenResponse } from "./session-runtime.ts";

export interface AuthorizationCodeChecks {
  expectedState: string;
  expectedNonce: string;
  pkceCodeVerifier: string;
  idTokenExpected: true;
}

export async function completeOAuthCallback(input: {
  store: CookieStore;
  transaction: OAuthTransactionCookies;
  requestUrl: string;
  redirectUri: string;
  exchange: (callbackUrl: URL, checks: AuthorizationCodeChecks) => Promise<SessionTokenResponse>;
  replaceSession: (tokens: SessionTokenResponse) => void;
}): Promise<boolean> {
  // Transaction state is consumed before any validation or remote token exchange.
  clearOAuthTransactionCookies(input.store);
  try {
    const { state, nonce, verifier } = input.transaction;
    if (!state || !nonce || !verifier) return false;

    const incomingUrl = new URL(input.requestUrl);
    const stateValues = incomingUrl.searchParams.getAll("state");
    const codes = incomingUrl.searchParams.getAll("code");
    if (stateValues.length !== 1 || stateValues[0] !== state || codes.length !== 1 || !codes[0]
      || incomingUrl.searchParams.has("error")) return false;

    const callbackUrl = new URL(input.redirectUri);
    incomingUrl.searchParams.forEach((value, key) => callbackUrl.searchParams.append(key, value));
    const tokens = await input.exchange(callbackUrl, {
      expectedState: state,
      expectedNonce: nonce,
      pkceCodeVerifier: verifier,
      idTokenExpected: true,
    });
    input.replaceSession(tokens);
    return true;
  } catch {
    // Failed callback attempts preserve any previously authenticated session.
    return false;
  }
}
