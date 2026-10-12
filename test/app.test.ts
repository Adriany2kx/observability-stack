import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, type RequestLog } from '../src/app.js';

test('HTTP outcomes, bounded labels, correlation, latency and input validation', async () => {
  const logs: RequestLog[] = [];
  const { server, registry } = createApp(event => logs.push(event));
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  try {
    const good = await fetch(base + '/work?delay_ms=25', { headers: { authorization: 'secret' } });
    assert.equal(good.status, 200);
    assert.equal((await good.json()).result, 'ok');
    assert.equal((await fetch(base + '/work?fail=1')).status, 500);
    for (const query of ['delay_ms=-1', 'delay_ms=2001', 'delay_ms=NaN', 'fail=yes', 'token=secret', 'fail=1&fail=0']) {
      assert.equal((await fetch(base + '/work?' + query)).status, 400);
    }
    assert.equal((await fetch(base + '/healthz')).status, 200);
    assert.equal((await fetch(base + '/unknown-secret-path')).status, 404);
    assert.equal((await fetch(base + '/work', { method: 'POST' })).status, 405);
    const response = await fetch(base + '/metrics');
    assert.match(response.headers.get('content-type') ?? '', /text\/plain/);
    const metrics = await registry.metrics();
    assert.match(metrics, /http_requests_total\{route="\/work",status_class="2xx"\} 1/);
    assert.match(metrics, /http_requests_total\{route="\/work",status_class="5xx"\} 1/);
    assert.match(metrics, /http_request_duration_seconds_count\{route="\/work"\} 9/);
    assert(!metrics.includes('unknown-secret-path'));
    assert(!JSON.stringify(logs).includes('secret'));
    assert.equal(logs[0]?.request_id, good.headers.get('x-request-id'));
    assert((logs[0]?.duration_ms ?? 0) >= 20);
    assert.equal(logs.find(event => event.status === 500)?.level, 'error');
    assert.equal(new Set(logs.map(event => event.request_id)).size, logs.length);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
