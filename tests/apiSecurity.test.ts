import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createBackendApp } from '../backend/src/app.ts';

function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const app = createBackendApp();
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

function closeTestServer(server: http.Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

test('Express API health, authentication guards, and 404 handling', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(async () => {
    await closeTestServer(server);
  });

  await t.test('GET /api/v1/health returns operational 200 status', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: { service: string; status: string };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.service, 'NexStock API');
    assert.equal(body.data.status, 'operational');
  });

  await t.test('GET /api/v1/auth/session rejects missing bearer token with 401', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/session`);
    assert.equal(res.status, 401);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'UNAUTHORIZED');
  });

  await t.test('GET /api/v1/auth/session rejects malformed bearer token with 401', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/session`, {
      headers: { Authorization: 'Bearer not.a.valid.jwt' },
    });
    assert.equal(res.status, 401);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_TOKEN');
  });

  await t.test('POST /api/v1/calculations/totals requires authentication', async () => {
    const res = await fetch(`${baseUrl}/api/v1/calculations/totals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{ productId: 'p1', quantity: 1, unitPrice: 10 }],
      }),
    });
    assert.equal(res.status, 401);
  });

  await t.test('POST /api/v1/uploads/image requires authentication', async () => {
    const res = await fetch(`${baseUrl}/api/v1/uploads/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'photo.png',
        mimeType: 'image/png',
        base64Data: 'AAAA',
      }),
    });
    assert.equal(res.status, 401);
  });

  await t.test('Unknown /api route returns structured 404 JSON', async () => {
    const res = await fetch(`${baseUrl}/api/v1/nonexistent-endpoint`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'ROUTE_NOT_FOUND');
  });
});
