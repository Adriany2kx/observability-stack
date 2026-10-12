# Architecture

```mermaid
flowchart LR
  Traffic[Traffic / failure / recovery script] --> API[TypeScript HTTP API]
  API -->|JSON lines, rotated file| Logs[Shared log volume]
  Logs --> Alloy[Grafana Alloy]
  Alloy -->|Loki push API| Loki[Loki: 48h retention]
  Prometheus[Prometheus: 31d / 2GB cap] -->|scrape /metrics every 15s| API
  Prometheus -->|rule evaluations| Alertmanager[Alertmanager: local alerts]
  Grafana[Grafana: provisioned dashboard] -->|PromQL| Prometheus
  Grafana -->|LogQL| Loki
```

On Compose each box is a container; API/Alloy share a named log volume. On k3s Alloy is a sidecar to the API, sharing `emptyDir`; other services have separate single-replica Deployments and local-path PVCs. Data sources use the same service DNS names in both environments. Prometheus scrapes one stable API Service; with one replica there is no cross-instance counter ambiguity.

## ADR 001: observed-request availability and retention

Accepted. Use a 30-day request-based SLO with a 0.1% failure budget. Instrument completed `/work` requests, exclude 4xx and operational paths, and initialize healthy and error counters. Sum reset-aware counter increases across eligible classes for the rolling SLI. With no eligible requests, return no sample. A scrape alert protects against falsely treating missing telemetry as a healthy service.

Retain 31 days of metrics despite shorter diagnostic log retention: a two-day metrics history cannot support a rolling 30-day claim. A 2 GB cap protects the small host but can shorten history. Keep the observed-history caveat visible in the dashboard and README. Prometheus `increase` uses scrape-based extrapolation, not an exact event ledger. Hard restarts can lose increments between scrapes. This portfolio demonstrates server-side measurement, not internet reachability; an external probe would be a separate SLI.

Use dual-window 14.4x and 6x burn alerts based on the Google SRE approach. No traffic suppresses these alerts and does not trigger an inactivity alert, because traffic is intentionally operator-controlled. The scrape alert still operates when traffic stops. Synthetic counter fixtures verify thresholds and recovery without changing live rules.

## ADR 002: file collection without host privileges

Accepted. Use Alloy and a shared rotated log file, rather than mounting the Docker socket or host log directories. Alloy is the current Grafana collector; file targets work identically in Compose and a Kubernetes sidecar. Logs carry bounded service labels, with request IDs and status retained in the JSON payload. No raw URL, query, headers or body is logged.

The active file plus one backup bounds source storage to about 20 MiB. File writes are synchronous to keep this small API's logger simple; at high traffic a proper asynchronous rotating logger would be needed. Collection can lose unread entries on rapid rotation or Pod replacement, and persistent telemetry lives on one node. These constraints are acceptable for this homelab, not an audit or production availability system.
