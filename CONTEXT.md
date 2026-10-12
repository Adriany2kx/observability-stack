# Observability

A lab for demonstrating how application health is measured and failures are detected.

## Language

**Availability**:
The fraction of eligible requests that succeed; server errors fail, while health checks and client errors are excluded.

**Availability SLO**:
A target of 99.9% availability over a rolling 30-day window.

**Error budget**:
The permitted failed-request fraction over the SLO window.

**Burn rate**:
The observed failed-request fraction divided by the permitted failed-request fraction.

**Portfolio demonstration**:
A reproducible exercise with documented steps and evidence of its outcome.

**Eligible request**:
A completed /work request with a 2xx, 3xx or 5xx status. All 4xx and operational routes are excluded.

**Zero traffic**:
No eligible counter increase means the SLI is undefined (No data), with no burn alert. Scrape health remains independently monitored.

**SLI**:
The observed service-level indicator used to compare actual availability with the SLO.

**Dual-window burn alert**:
A budget-consumption threshold that must be exceeded in both a long and a short window.

**Scrape**:
Prometheus periodically retrieving an application's metric snapshot. A failed scrape is missing telemetry, not a measured failed request.

**Retention**:
How long telemetry is kept. This lab retains metrics for 31 days (2 GB cap), Loki logs for 48 hours, and rotates source logs at 10 MiB.

**Observed history**:
Available scrape data; it can be shorter than the SLO window after startup, outages or eviction.

**Correlation ID**:
A generated request identifier returned in x-request-id and included in JSON logs, never a metric label.
