type ApiEvent = {
  requestContext?: {
    requestId?: string;
    authorizer?: { jwt?: { claims?: Record<string, unknown> } };
  };
};

export async function handler(event: ApiEvent) {
  // Placeholder only: API Gateway supplies verified JWT claims. This handler does not load
  // the active Users profile or enforce role, approval, or resource ownership.
  const requestId = event.requestContext?.requestId ?? 'unknown';
  const claims = event.requestContext?.authorizer?.jwt?.claims;
  if (!claims || claims.token_use !== 'access' || typeof claims.sub !== 'string' || claims.sub.length === 0) {
    return {
      statusCode: 401,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'A valid access token is required.',
        requestId,
      }),
    };
  }
  return {
    statusCode: 500,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      code: 'INTERNAL_ERROR',
      message: 'The requested operation is not available.',
      requestId,
    }),
  };
}

export async function postConfirmation<T>(event: T): Promise<T> {
  // Profile bootstrap behavior is implemented with the domain workflows phase.
  return event;
}
