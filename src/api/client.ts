export class ApiNotConfiguredError extends Error {
  constructor() {
    super("The Ushma API is not configured. Demo screens do not send data to a backend.");
    this.name = "ApiNotConfiguredError";
  }
}

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export interface AccessTokenSource {
  getAccessToken(): Promise<string | null>;
}

/** Browser transport only; authorization and ownership must still be verified by Lambda. */
export function createApiClient(tokenSource: AccessTokenSource) {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!baseUrl) throw new ApiNotConfiguredError();

    const accessToken = await tokenSource.getAccessToken();
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    if (init.body) headers.set("Content-Type", "application/json");
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);

    const response = await fetch(new URL(path, baseUrl), { ...init, headers });
    if (!response.ok) throw new ApiRequestError("The request could not be completed.", response.status);
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  return { request };
}
