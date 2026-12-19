type ApiEvent = { requestContext?: { requestId?: string } };

export async function handler(event: ApiEvent) {
  return {
    statusCode: 501,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      code: 'NOT_IMPLEMENTED',
      message: 'This infrastructure foundation has no domain handler yet.',
      requestId: event.requestContext?.requestId,
    }),
  };
}

export async function postConfirmation<T>(event: T): Promise<T> {
  // Profile bootstrap behavior is implemented with the domain workflows phase.
  return event;
}
