# Observability portfolio lab

A standalone sample API and a local Prometheus, Grafana, Loki, Alloy and Alertmanager stack. It answers: how much traffic is served, which requests fail, how slow they are, and whether failures are consuming the availability budget.

## Start with Docker Compose

Prerequisites: Docker with Compose and about 2 GB spare memory; Node 20+ and npm for tests and traffic generation. Run all commands from this repository. Images are pinned for repeatability, not claimed to be the latest patch releases.

1. Create an ignored `.env` file containing `GRAFANA_PASSWORD=your-local-password` (choose your own password).
2. Run `docker compose up -d --build`.
3. Run `npm ci` and `npm run demo -- healthy 60`.
4. Open [Grafana](http://localhost:3000/d/sample-api/availability), username `admin`, using your password. The dashboard and both data sources are provisioned from files. Allow roughly 30 seconds for two scrapes and Loki startup.

[Prometheus](http://localhost:9090) and [Alertmanager](http://localhost:9093) are available locally. API: `http://localhost:8080/work`, `/healthz`, `/metrics`. All host ports bind to loopback. Loki and Alloy have no host ports. Alertmanager retains alerts locally; it sends no external notifications. `page` and `ticket` are illustrative severities, not configured paging destinations.

`docker compose down` stops the stack and preserves volumes. `docker compose down -v` **deletes this lab's stored metrics, logs and Grafana database**. Changing the environment password does not reset the admin password in an existing Grafana database; use Grafana's password reset procedure.

## Availability contract

The target is **99.9% over a rolling 30 days**. Eligible completed requests are `/work` responses with classes 2xx, 3xx or 5xx. All 5xx responses fail. All client errors (4xx), health checks, unmatched paths and telemetry requests are excluded. Availability = `1 - failed / eligible`; allowed failure fraction = `0.001`; remaining budget = `1 - failure_fraction / 0.001` (negative means exhausted).

Zero eligible requests produce **No data**, not 100% availability. Burn alerts do not fire without eligible traffic. Missing/unreachable scrape targets trigger `ApiScrapeUnavailable` after one minute. These server-side counters cannot count requests that never reach the process, connection failures or requests lost before completion; the scrape alert is a separate guard, not an invented SLI denominator.

Prometheus keeps 31 days, capped at 2 GB. A new deployment shows availability over its observed history until 30 days exist; size-based eviction, outages and counter loss can shorten that history. It is not evidence of a full 30-day SLO until coverage is established. Loki keeps 48 hours; compaction deletion is asynchronous. Local app log files rotate at 10 MiB with one backup. Alloy tails the active file without a Docker socket. Very fast rotation can lose unread logs; these are diagnostic logs, not an audit trail.

Fast burn uses **14.4x in both 1h and 5m** windows. Slow burn uses **6x in both 6h and 30m** windows. At steady request volume these correspond to roughly 2% budget consumption in 1h and 5% in 6h. Both windows must breach; the short window improves reset behavior. No extra `for` delays are added to burn alerts. Sparse traffic can make request ratios noisy; use the synthetic tests for deterministic evidence. See [the demo and response runbook](docs/demo.md).

## Verify

```sh
npm ci
npm test
npm run typecheck
docker compose config --quiet
docker compose exec prometheus promtool check config /etc/prometheus/prometheus.yml
docker compose exec prometheus promtool test rules /etc/prometheus/tests.yml
docker compose exec alertmanager amtool check-config /etc/alertmanager/alertmanager.yml
docker compose exec loki /usr/bin/loki '-config.file=/etc/loki/config.yml' '-verify-config'
docker compose exec alloy alloy validate /etc/alloy/config.alloy
kubectl kustomize .
```

Alternatively install official `promtool` and run `npm run rules:test`. Synthetic rule tests evaluate hours of data in seconds; they cover healthy/within-budget, both burn thresholds, zero traffic, exclusions, recovery, scrape failure and absent target configuration. They do not require changing production rules or waiting days. Run `GRAFANA_PASSWORD=... node scripts/verify-stack.mjs` in a POSIX shell, or set `$env:GRAFANA_PASSWORD='...'` first in PowerShell, to check the running stack. [Recorded validation](docs/validation.md) distinguishes completed checks from limitations.

## Single-node k3s

Requires a working k3s node with `local-path` StorageClass, about 4 GB system RAM and 10 GB free disk. Deployments are single replicas with `Recreate`, resource bounds, ClusterIP services and no ingress. This is a homelab, with downtime during upgrades and node failure; it is not highly available.

Build on a machine matching the node architecture, then transfer the image archive to that node:

```sh
docker build -t observability-api:local .
mkdir -p work
docker save -o work/observability-api.tar observability-api:local
# On the k3s node, after transferring the tar:
sudo k3s ctr images import observability-api.tar
kubectl create namespace observability --dry-run=client -o yaml | kubectl apply -f -
kubectl -n observability create secret generic grafana-auth --from-literal=password='YOUR_LOCAL_PASSWORD'
kubectl apply -k .
kubectl -n observability get pods,pvc
kubectl -n observability rollout status deployment/api
kubectl -n observability rollout status deployment/grafana
kubectl -n observability port-forward service/grafana 3000:3000
# Separate terminals:
kubectl -n observability port-forward service/api 8080:8080
kubectl -n observability port-forward service/prometheus 9090:9090
kubectl -n observability port-forward service/alertmanager 9093:9093
```

The same traffic commands work over API port-forwarding. API and Alloy share a bounded `emptyDir` log volume; it is lost on Pod replacement. Prometheus, Loki, Alertmanager and Grafana use PVCs. Kubernetes' own stdout rotation is managed by the node's kubelet. ConfigMaps are generated from the Compose configuration, including rules and dashboards; `kubectl apply -k .` updates references to their new hashes. For subsequent API rebuilds, import the new image and run `kubectl -n observability rollout restart deployment/api`. Store neither passwords nor image archives in Git. Deleting the namespace deletes its PVCs and can delete their local-path storage.

## Design and sources

- [Architecture and consequential decisions](docs/architecture.md)
- [Glossary](CONTEXT.md)
- [Prometheus recording rules](https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/) and [rule unit testing](https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/)
- [Google SRE: alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)
- [Loki filesystem configuration](https://grafana.com/docs/loki/latest/configure/examples/configuration-examples/) and [retention](https://grafana.com/docs/loki/latest/operations/storage/retention/)
- [Alloy file collection](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.file/)
- [Grafana provisioning](https://grafana.com/docs/grafana/latest/administration/provisioning/)
- [Kubernetes Kustomize](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/)
- [Official Node client](https://github.com/prometheus/client_js): the project uses the Node-20-compatible `prom-client` 15.x predecessor. The renamed `@prometheus-io/client` now requires Node 22+; migrate when dropping the lab's Node 20 compatibility.

No remote repository, paid infrastructure or dependencies on other portfolio projects are required.
