export interface OAuthSettings {
  issuer: URL;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  hostedUiOrigin: URL;
  logoutUri: string;
  appOrigin: string;
  apiBaseUrl: URL;
}

export type OAuthEnvironment = Record<string, string | undefined>;

export function loadOAuthSettings(env: OAuthEnvironment): OAuthSettings {
  const issuer = readUrl(required(env, "USHMA_COGNITO_ISSUER"), "USHMA_COGNITO_ISSUER");
  if (issuer.protocol !== "https:" || issuer.hostname !== "cognito-idp.ap-south-1.amazonaws.com"
    || issuer.port || issuer.search || issuer.hash || !/^\/ap-south-1_[A-Za-z0-9]+$/.test(issuer.pathname)) {
    throw new Error("USHMA_COGNITO_ISSUER must identify a Mumbai Cognito User Pool.");
  }

  const appOriginUrl = readUrl(required(env, "USHMA_APP_ORIGIN"), "USHMA_APP_ORIGIN");
  if (appOriginUrl.pathname !== "/" || appOriginUrl.search || appOriginUrl.hash) throw new Error("USHMA_APP_ORIGIN must be an origin only.");

  const callbackUrl = readUrl(required(env, "USHMA_COGNITO_REDIRECT_URI"), "USHMA_COGNITO_REDIRECT_URI");
  if (callbackUrl.search || callbackUrl.hash || callbackUrl.origin !== appOriginUrl.origin
    || callbackUrl.pathname !== "/api/auth/callback/cognito") {
    throw new Error("USHMA_COGNITO_REDIRECT_URI must be the fixed same-origin Cognito callback URL.");
  }

  const hostedUiOrigin = readUrl(required(env, "USHMA_COGNITO_HOSTED_UI_ORIGIN"), "USHMA_COGNITO_HOSTED_UI_ORIGIN");
  if (hostedUiOrigin.protocol !== "https:" || hostedUiOrigin.port || hostedUiOrigin.pathname !== "/"
    || hostedUiOrigin.search || hostedUiOrigin.hash) {
    throw new Error("USHMA_COGNITO_HOSTED_UI_ORIGIN must be an HTTPS origin only.");
  }

  const logoutUrl = readUrl(required(env, "USHMA_COGNITO_LOGOUT_URI"), "USHMA_COGNITO_LOGOUT_URI");
  if (logoutUrl.origin !== appOriginUrl.origin || logoutUrl.hash) {
    throw new Error("USHMA_COGNITO_LOGOUT_URI must use USHMA_APP_ORIGIN and cannot include a fragment.");
  }

  const apiBaseUrl = readUrl(required(env, "USHMA_API_BASE_URL"), "USHMA_API_BASE_URL");
  if (apiBaseUrl.search || apiBaseUrl.hash) throw new Error("USHMA_API_BASE_URL cannot include a query or fragment.");
  validateApiDestination(apiBaseUrl, env.USHMA_API_CUSTOM_DOMAIN);

  return {
    issuer,
    clientId: required(env, "USHMA_COGNITO_CLIENT_ID"),
    clientSecret: required(env, "USHMA_COGNITO_CLIENT_SECRET"),
    redirectUri: callbackUrl.href,
    hostedUiOrigin,
    logoutUri: logoutUrl.href,
    appOrigin: appOriginUrl.origin,
    apiBaseUrl,
  };
}

/** Metadata was fetched from the fixed Cognito issuer; bind managed login to that pool's endpoint. */
export function validateCognitoMetadata(
  settings: OAuthSettings,
  metadata: { issuer?: string; authorization_endpoint?: string },
  supportsS256: boolean,
): void {
  if (metadata.issuer !== settings.issuer.href) throw new Error("Cognito discovery issuer does not match the configured User Pool.");
  if (typeof metadata.authorization_endpoint !== "string") throw new Error("Cognito discovery has no authorization endpoint.");
  const authorizationEndpoint = readUrl(metadata.authorization_endpoint, "Cognito authorization endpoint");
  if (authorizationEndpoint.protocol !== "https:" || authorizationEndpoint.origin !== settings.hostedUiOrigin.origin) {
    throw new Error("Cognito managed-login origin does not match the discovered User Pool endpoint.");
  }
  if (!supportsS256) throw new Error("Cognito must support S256 PKCE.");
}

function validateApiDestination(apiBaseUrl: URL, configuredCustomDomain?: string): void {
  const localHttp = apiBaseUrl.protocol === "http:" && ["localhost", "127.0.0.1"].includes(apiBaseUrl.hostname);
  if (apiBaseUrl.protocol !== "https:" && !localHttp) throw new Error("USHMA_API_BASE_URL must use HTTPS except on localhost.");
  if (apiBaseUrl.username || apiBaseUrl.password) throw new Error("USHMA_API_BASE_URL cannot include credentials.");
  if (localHttp) return;
  if (apiBaseUrl.port) throw new Error("USHMA_API_BASE_URL cannot use a nonstandard port.");

  const isMumbaiApiGateway = /^[a-z0-9-]+\.execute-api\.ap-south-1\.amazonaws\.com$/.test(apiBaseUrl.hostname);
  if (isMumbaiApiGateway && !configuredCustomDomain) return;

  const approvedDomain = configuredCustomDomain?.trim().toLowerCase();
  if (!approvedDomain || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(approvedDomain)
    || apiBaseUrl.hostname !== approvedDomain) {
    throw new Error("USHMA_API_BASE_URL must use a Mumbai API Gateway endpoint or the exact USHMA_API_CUSTOM_DOMAIN allowlist entry.");
  }
}

function required(env: OAuthEnvironment, name: string): string {
  const value = env[name];
  if (!value?.trim()) throw new Error(`${name} is required for Cognito authentication.`);
  return value.trim();
}

function readUrl(value: string, name: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL.`);
  }
  const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol !== "https:" && !localHttp) throw new Error(`${name} must use HTTPS (HTTP is allowed only on localhost).`);
  if (url.username || url.password) throw new Error(`${name} cannot include credentials.`);
  return url;
}
