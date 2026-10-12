import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const [phase = 'healthy', seconds = '60', target = 'http://127.0.0.1:8080'] = process.argv.slice(2);
assert(['healthy', 'failure', 'recovery', 'client-errors', 'latency'].includes(phase), 'Invalid phase');
assert(/^\d+$/.test(seconds) && Number(seconds) > 0 && Number(seconds) <= 3600, 'Duration must be 1..3600 seconds');
const url = new URL('/work', target);
if (phase === 'failure') url.searchParams.set('fail', '1');
if (phase === 'client-errors') url.searchParams.set('delay_ms', '-1');
if (phase === 'latency') url.searchParams.set('delay_ms', '250');
const expected = phase === 'failure' ? 500 : phase === 'client-errors' ? 400 : 200;
let count = 0;
const end = Date.now() + Number(seconds) * 1000;
while (Date.now() < end) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, expected, 'Unexpected demo response');
  await response.text();
  count++;
  await sleep(100);
}
console.log(JSON.stringify({ phase, requests: count, status: expected }));
