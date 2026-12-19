import assert from 'node:assert/strict';
import test from 'node:test';
import { handler } from '../functions/handlers';

test('Lambda route stub rejects absent or non-access authorizer claims', async () => {
  const missing = await handler({ requestContext: { requestId: 'req-missing' } });
  const idToken = await handler({ requestContext: { requestId: 'req-id', authorizer: { jwt: { claims: { sub: 'sub-1', token_use: 'id' } } } } });
  for (const response of [missing, idToken]) {
    assert.equal(response.statusCode, 401);
    assert.deepEqual(JSON.parse(response.body), {
      code: 'AUTHENTICATION_REQUIRED',
      message: 'A valid access token is required.',
      requestId: response === missing ? 'req-missing' : 'req-id',
    });
  }
});

test('Lambda placeholder requires API Gateway access-token claims before its unavailable response', async () => {
  const response = await handler({ requestContext: { requestId: 'req-access', authorizer: { jwt: { claims: { sub: 'sub-1', token_use: 'access' } } } } });
  assert.equal(response.statusCode, 500);
  assert.deepEqual(JSON.parse(response.body), {
    code: 'INTERNAL_ERROR', message: 'The requested operation is not available.', requestId: 'req-access',
  });
});
