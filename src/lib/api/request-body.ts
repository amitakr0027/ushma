/** Maximum buffered JSON payload accepted by the Next.js API BFF (64 KiB). S3 proof bytes upload directly to S3. */
export const MAX_JSON_API_BODY_BYTES = 64 * 1024;

export class RequestBodyTooLargeError extends Error {
  constructor() {
    super("API request body exceeds the configured limit.");
    this.name = "RequestBodyTooLargeError";
  }
}

/** Reads incrementally and cancels as soon as the limit is crossed. */
export async function readBoundedRequestBody(
  request: Request,
  maxBytes = MAX_JSON_API_BODY_BYTES,
): Promise<ArrayBuffer> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength && /^\d+$/.test(declaredLength) && Number(declaredLength) > maxBytes) {
    throw new RequestBodyTooLargeError();
  }
  if (!request.body) return new ArrayBuffer(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new RequestBodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer;
}
