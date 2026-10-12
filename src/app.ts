import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Counter, Histogram, Registry } from 'prom-client';

export type RequestLog = {
  time: string; event: 'request_completed'; level: 'info' | 'error';
  request_id: string; method: string; route: string; status: number; duration_ms: number;
};

export function createApp(log: (event: RequestLog) => void) {
  const registry = new Registry();
  const requests = new Counter({ name: 'http_requests_total', help: 'Completed requests',
    labelNames: ['route', 'status_class'], registers: [registry] });
  const duration = new Histogram({ name: 'http_request_duration_seconds', help: 'Completed request latency',
    labelNames: ['route'], buckets: [0.005, 0.025, 0.1, 0.25, 0.5, 1, 2], registers: [registry] });
  // Initialize both eligible classes so a healthy service has a real zero error numerator.
  requests.labels('/work', '2xx').inc(0);
  requests.labels('/work', '5xx').inc(0);
  const server = createServer((req, res) => {
    void handle().catch(() => {
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end('{"error":"internal_error"}');
    });
    async function handle() {
      const start = performance.now();
      const requestId = randomUUID();
      const url = new URL(req.url ?? '/', 'http://localhost');
      const route = ['/work', '/healthz', '/metrics'].includes(url.pathname) ? url.pathname : 'unmatched';
      res.setHeader('x-request-id', requestId);
      res.on('finish', () => {
        const seconds = (performance.now() - start) / 1000;
        requests.labels(route, `${Math.floor(res.statusCode / 100)}xx`).inc();
        duration.labels(route).observe(seconds);
        log({ time: new Date().toISOString(), event: 'request_completed',
          level: res.statusCode >= 500 ? 'error' : 'info', request_id: requestId,
          method: ['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS', 'PATCH'].includes(req.method ?? '') ? (req.method ?? 'OTHER') : 'OTHER',
          route, status: res.statusCode, duration_ms: Math.round(seconds * 1000) });
      });
      if (req.method !== 'GET') {
        res.writeHead(405, { allow: 'GET' }); res.end(); return;
      }
      if (route === '/metrics') {
        res.setHeader('content-type', registry.contentType); res.end(await registry.metrics()); return;
      }
      res.setHeader('content-type', 'application/json');
      if (route === '/healthz') { res.end('{"status":"ok"}'); return; }
      if (route !== '/work') { res.writeHead(404); res.end('{"error":"not_found"}'); return; }
      const delay = url.searchParams.get('delay_ms') ?? '0';
      const fail = url.searchParams.get('fail') ?? '0';
      if (!/^\d{1,4}$/.test(delay) || Number(delay) > 2000 || !['0', '1'].includes(fail)
        || [...url.searchParams.keys()].some(key => !['delay_ms', 'fail'].includes(key))
        || url.searchParams.getAll('delay_ms').length > 1 || url.searchParams.getAll('fail').length > 1) {
        res.writeHead(400); res.end('{"error":"invalid_query"}'); return;
      }
      await new Promise(resolve => setTimeout(resolve, Number(delay)));
      res.writeHead(fail === '1' ? 500 : 200);
      res.end(JSON.stringify(fail === '1' ? { error: 'demo_failure' } : { result: 'ok' }));
    }
  });
  server.requestTimeout = 5000;
  return { server, registry };
}
