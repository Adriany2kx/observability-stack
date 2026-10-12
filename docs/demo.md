# Demo and response runbook

Start the stack as in the README. Keep the dashboard, Prometheus Alerts and Alertmanager open. Commands run from this repository; each traffic phase is bounded and exits on an unexpected response. Failure is request-scoped and cannot accidentally leave a persistent fault mode enabled.

| Phase | Command | Expected evidence |
| --- | --- | --- |
| Baseline | `npm run demo -- healthy 60` | 2xx counter rises; error rate zero; JSON logs; availability approaches 100% |
| Client exclusion | `npm run demo -- client-errors 30` | 400 counter rises; eligible denominator does not increase from these requests |
| Latency | `npm run demo -- latency 60` | p95 work latency rises toward 250 ms; SLO remains available |
| Failure | `npm run demo -- failure 120` | 5xx rises; JSON logs show status 500; burn rates increase |
| Recovery | `npm run demo -- recovery 360` | New responses return 200; 5m burn gate clears; historical budget spend remains |

At low volume with only a minute of baseline, 100% failure should trigger both burn alerts within a few scrapes. Long windows contain only available history on a fresh stack: this quick demo demonstrates the pipeline, not six hours of sustained evidence. Alertmanager groups after 10 seconds and inhibits the slow notification under fast burn. It sends no external message. Inspect both rules in Prometheus even if only the fast alert appears uninhibited in Alertmanager.

A 30m gate can take up to roughly 30 minutes of healthy traffic to clear; a 5m gate up to roughly five minutes. Exact timing depends on the preceding traffic mix. `npm run demo -- recovery 1800` supplies that longer recovery if needed. Do not mislabel a historical budget deficit as a current outage.

## Deterministic burn proof (seconds, no running API required)

```sh
docker compose exec prometheus promtool test rules /etc/prometheus/tests.yml
# Or official local promtool:
promtool test rules prometheus/tests.yml
```

Fixtures advance counters once per simulated minute. At 7h: 2% failures yield burn 20x and both alerts; 0.8% yields burn 8x and only slow; 0.1% stays at budget; healthy and zero-traffic fixtures do not alert. Client errors and health-check failures cannot spend the budget. A recovery fixture proves both alerts clear, and scrape fixtures cover pending, firing, recovery and missing target configuration. These tests evaluate the shipped rules, not duplicated JavaScript implementations of them. Floating-point comparisons use Prometheus' supported tolerance.

## Scrape outage / routing demo

```sh
docker compose stop api
# Wait at least 90 seconds; inspect Prometheus and Alertmanager.
docker compose start api
```

`ApiScrapeUnavailable` enters pending, then firing after one minute. It appears in local Alertmanager after grouping. After restart, wait for a successful scrape and resolution. Compose named log volume survives. On k3s use `kubectl -n observability scale deployment/api --replicas=0`, then restore `--replicas=1`; this also stops the Alloy sidecar and removes the ephemeral log volume.

## Respond using telemetry

**Burn:** inspect `slo:burn_rate:1h`, `slo:burn_rate:5m`, `slo:burn_rate:6h` and `slo:burn_rate:30m`. In Grafana Explore, query `{service="sample-api"} | json | status >= 500`. Copy a `request_id` and narrow with `{service="sample-api"} | json | request_id="THE_ID"`. Compare error rate and latency. Stop failure traffic and run recovery; verify current burn resolves while historical budget remains spent. The dashboard's embedded response panel is the local runbook destination attached to every alert.

**Scrape unavailable:** inspect Prometheus Targets and `up{job="sample-api"}`; check `docker compose ps` and `docker compose logs api prometheus`, or Kubernetes Pods and endpoints. Check `/healthz` and `/metrics`; restore process, networking or service configuration. A missing target is also alerted. Do not trust the SLI until scraping works.

**No traffic:** No data is expected before two scrapes and any eligible counter increase. Run healthy traffic. Do not treat a blank SLI as proof of 100% uptime. **No logs:** check Alloy logs, source file readability and Loki `/ready`; allow startup/flush time. **Budget exhausted:** a negative remaining fraction means the observed 30-day target is missed; recovery does not refund past failures immediately.

## Portfolio evidence checklist

Capture the baseline dashboard, induced 5xx logs with a response request ID, firing burn alerts, scrape alert in local Alertmanager and resolved current alerts after recovery. Preserve the rule-test success and commands used alongside screenshots. State actual history duration and any unverified environments. No screenshots or live 30-day claims are manufactured by this project.
