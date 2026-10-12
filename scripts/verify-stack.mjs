import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

assert(process.env.GRAFANA_PASSWORD, 'Set GRAFANA_PASSWORD to the running Grafana password');
const headers = { authorization: 'Basic ' + Buffer.from('admin:' + process.env.GRAFANA_PASSWORD).toString('base64') };
async function json(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(5000) });
  assert(response.ok, `${url}: ${response.status}`);
  return response.json();
}
async function eventually(check) {
  const end = Date.now() + 90000;
  let last;
  while (Date.now() < end) {
    try { await check(); return; } catch (error) { last = error; await sleep(3000); }
  }
  throw last;
}
await eventually(async () => {
  const dashboard = await json('http://127.0.0.1:3000/api/dashboards/uid/sample-api', { headers });
  assert.equal(dashboard.dashboard.uid, 'sample-api');
  const sources = await json('http://127.0.0.1:3000/api/datasources', { headers });
  assert(sources.some(source => source.uid === 'prometheus'));
  assert(sources.some(source => source.uid === 'loki'));
});
const failure = await fetch('http://127.0.0.1:8080/work?fail=1');
assert.equal(failure.status, 500);
await failure.text();
const requestId = failure.headers.get('x-request-id');
assert(requestId);
assert.equal((await fetch('http://127.0.0.1:8080/work')).status, 200);
await eventually(async () => {
  const query = new URL('http://127.0.0.1:9090/api/v1/query');
  query.searchParams.set('query', 'http_requests_total{job="sample-api",route="/work",status_class="5xx"}');
  const metrics = await json(query);
  assert(metrics.data.result.some(result => Number(result.value[1]) >= 1));
  const rules = await json('http://127.0.0.1:9090/api/v1/rules');
  assert.equal(rules.data.groups[0].rules.length, 9);
  assert(rules.data.groups[0].rules.every(rule => rule.health === 'ok'));
  const logs = new URL('http://127.0.0.1:3000/api/datasources/proxy/uid/loki/loki/api/v1/query_range');
  logs.searchParams.set('query', `{service="sample-api"} | json | request_id="${requestId}"`);
  logs.searchParams.set('since', '5m');
  const events = await json(logs, { headers });
  assert(events.data.result.some(stream => stream.values.some(value => JSON.parse(value[1]).status === 500)));
});
assert.equal((await json('http://127.0.0.1:9093/api/v2/status')).config.original.includes('receiver: local'), true);
console.log('PASS: dashboard, data sources, live 5xx scrape, rule health, correlated Loki log, local Alertmanager route');
