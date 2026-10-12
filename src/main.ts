import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { createApp } from './app.js';

const file = process.env.LOG_FILE;
if (file) mkdirSync(dirname(file), { recursive: true });
const port = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const { server } = createApp(event => {
  const line = JSON.stringify(event) + '\n';
  process.stdout.write(line);
  if (file) {
    // shortcut: synchronous writes and one backup suit lab traffic; use an async rotating logger before scaling.
    try {
      if (existsSync(file) && statSync(file).size >= 10 * 1024 * 1024) renameSync(file, file + '.1');
      appendFileSync(file, line);
    } catch (error) {
      process.stderr.write(JSON.stringify({ event: 'log_write_failed', level: 'error',
        message: error instanceof Error ? error.message : 'Unknown error' }) + '\n');
    }
  }
});
server.listen(port, '0.0.0.0');
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
});
