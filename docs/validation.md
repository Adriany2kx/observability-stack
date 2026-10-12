# Validation record

Verified locally on 12 October 2026 (Europe/London), with Node 20.19.0, npm 10.8.2, Docker Engine 29.1.5 and Compose 5.0.1. Docker build used the pinned Node 22 image. Network and Docker access were initially blocked by the sandbox; authorized verification outside it succeeded.

| Check | Result |
| --- | --- |
| `npm test` | Passed: real HTTP successes, induced 500, invalid queries, health/metrics, unmatched route, method rejection, latency, correlation and secret omission |
| `npm run typecheck` | Passed with strict TypeScript |
| npm install audit | 0 vulnerabilities reported across the installed dependency tree |
| `docker compose config --quiet` | Passed |
| `docker compose up -d --build` | Built API and started all six services |
| Prometheus `promtool check config` | Passed: configuration and nine rules |
| Prometheus `promtool test rules` | Passed on Windows and inside the shipped container: nine synthetic scenarios |
| Alertmanager `amtool check-config` | Passed: local receiver, grouping and inhibition |
| Loki `-verify-config` | Passed (quote flags in PowerShell) |
| Alloy `validate` | Passed |
| `scripts/verify-stack.mjs` | Passed: provisioned dashboard/data sources, live scraped 5xx, healthy rule evaluation, correlated Loki log, local Alertmanager route |
| Live failure traffic | 182 requests returned 500; `AvailabilityBurnFast` reached Alertmanager |
| Live outage / recovery | Stopped API; `ApiScrapeUnavailable` reached Alertmanager, then disappeared after successful restart/scraping |
| Collector startup regression | Stopped API, preserved its active log under another name, restarted Alloy with no active file, then restarted API. New correlated request log reached Loki without restarting Alloy |
| Other demo phases | Healthy: 18 requests/200; client errors: 18/400; latency: 6/200; recovery: 18/200 |
| `kubectl kustomize .` | Passed; inspected hashed ConfigMap references, namespaces, services and PVC wiring |

The collector regression first failed with static file targets when Alloy started before the log file existed. The shipped configuration uses periodic built-in file discovery, correcting the shared Compose and k3s configuration.

Burn recovery and both thresholds were verified with synthetic time-series fixtures, including high long-window burn after the short-window gates cleared. Live scrape-alert delivery and resolution were independently verified through Alertmanager's API. Full live burn-window expiry was not awaited.

No Kubernetes context was configured, so no k3s runtime, API-server schema/admission, image import or local-path PVC behavior was tested. No browser screenshot review, image vulnerability scan, load/soak test or 30-day continuous measurement was performed. The dependency audit is not an image or system security audit. The Node-20-compatible `prom-client` package is deprecated upstream; its current successor requires Node 22+.

Temporary verification containers and their newly created lab volumes were removed after checking. No `.env`, credentials, telemetry data or downloaded tools are committed. No remote was configured and nothing was pushed. To reproduce, follow the README and use your own Grafana password.
