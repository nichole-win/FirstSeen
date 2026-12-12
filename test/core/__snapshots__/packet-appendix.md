# Evidence appendix: CVE-2026-48710 · Brindlewarm Thermal · Heatwise TH-200

> Evidence suggests when your organisation may have had the information; "arguable" is not a legal determination and not legal advice. The "started" clock is when a person confirmed awareness in FirstSeen.

## Clocks

- Started: 2026-12-12 14:00 UTC
- Arguable: 2026-12-09 10:00 UTC
- The arguable clock was set by: affects

## Data sources

Feeds used: KEV: live · OSV: live

## Evidence (4, oldest first)

### 1. EXPLOITED · kev

- Time: on or before 2026-12-07 (the source gives the date only)
- Basis: direct (read from the source)
- Source: [https://www.cisa.gov/known-exploited-vulnerabilities-catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog)

### 2. MENTIONED · confluence-version

- Time: 2026-12-08 09:30 UTC
- Basis: direct (read from the source)
- By: Engineer
- Source: [page 1 v3](https://one-atlas-ilft.atlassian.net/wiki/spaces/FSDEMO/pages/1)

> Mailing list digest: CVE-2026-48710 affects the libcoilsync library used in several sensor gateways. Worth watching.

### 3. AFFECTS PRODUCT · sbom

- Time: 2026-12-09 10:00 UTC
- Basis: direct (read from the source)
- Source: [page 2 v2](https://one-atlas-ilft.atlassian.net/wiki/spaces/FSDEMO/pages/2)

> pkg:npm/libcoilsync@2.3.1 is in the TH-200 backend SBOM \(version in range\).

### 4. EXPLOITED · confluence-version

- Time: 2026-12-12 09:00 UTC
- Basis: inferred (read from wording)
- By: Engineer
- Source: [page 1 v7](https://one-atlas-ilft.atlassian.net/wiki/spaces/FSDEMO/pages/1)

> Partner report: CVE-2026-48710 is being actively exploited in the wild against sensor gateways.

## Integrity

SHA-256: `9e694acdb5951f42b52cf930d1c37634ae747c770272fa9411ffcc4b0e66ae47`

The digest covers the evidence timestamps, source links, review decisions, both clocks and the case dates, as shown to the person who built this packet. The same digest is inside the downloadable `.json` audit bundle, which explains how to recompute it. A digest shows that the data was not changed afterwards; it is not a signature.
