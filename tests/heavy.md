# Multiplayer client benchmarks

Run `python3 tests/heavy.py` from the repository root with Python Playwright and Chromium installed. To compare revisions, run the same heavy.py and heavy.js files in both checkouts. The script serves files on loopback. It requires no game server.

The benchmark measures individual client operations in headless Chromium. It does not measure network load or end-to-end frame rate. Each collision sample averages ten passes over seeded encounters with collision flags reset between passes. The rendering sample averages five frames with eight moving wormholes and a canvas readback. Five warmup batches precede 30 measured batches. The ring cache is warm during measurement.

## Comparing runs

Use the [README setup](../README.md#tests-and-benchmarks) and run from the repository root.

```sh
python3 tests/heavy.py --runs 5 --output /tmp/yawc-before.json
# After making the change, use the same machine and browser.
python3 tests/heavy.py --runs 5 --compare /tmp/yawc-before.json --output /tmp/yawc-after.json
```

Each scene reports the median of the runs’ batch medians and the median of their batch p95 values. The command fails if a reference scene disappears or hit counts change between runs or against the supplied baseline. CI also fails if the benchmark cannot run. A median or p95 increase over 10% is an advisory signal. Repeat measurements under similar load and check the absolute difference, especially for very short operations.

[baseline.json](baseline.json) records five runs with the Git HEAD revision, platform and Chromium version. Use `--compare tests/baseline.json` for a quick reference. Hosted runners vary, so use paired local runs for performance claims. Refresh the reference only from a clean, reviewed revision with the same workloads and explain changes in the PR.

## Sample results

Milliseconds per pass, median / 95th percentile of batch averages, measured on the same host against Phase 1 commit `dfa6088`. Timing varies by machine. Hit counts agreed across revisions.

| Scene | Phase 1 | Phase 2 | Hits |
| --- | ---: | ---: | ---: |
| 120 enemies, 80 shots | 0.18 / 0.52 | 0.11 / 0.36 | 16 |
| 400 enemies, 200 shots | 1.52 / 2.66 | 0.66 / 1.11 | 70 |
| 400 enemies, 200 shots clustered | 0.97 / 1.20 | 0.31 / 0.38 | 195 |
| 400 polygon enemies, 8 polygon targets | 0.12 / 0.24 | 0.04 / 0.13 | 4 |
| 8 visible wormholes | 2.14 / 3.02 | 0.82 / 0.96 | — |

The largest collision median used about 4% of a 16.67 ms frame. Keep the ordered pair traversal for now. Revisit spatial partitioning if larger matches or slower devices show significant frame pressure from collisions. A candidate index must preserve hit order and handle expanding radial attacks.

Each wormhole lazily caches up to 20 ring images. Eight fully populated caches use about 17.9 MiB of raw RGBA pixels before browser overhead. Labels, team markers and outgoing effects remain dynamic.

## Phase 3 geometry check

This run compares a fresh checkout of `88401b4` with Phase 3 on the same host. Values are median / 95th percentile in milliseconds per pass. The clustered case takes more time with exact polygon tests. Timings vary between runs.

| Scene | Main | Phase 3 | Hits before → after |
| --- | ---: | ---: | ---: |
| 120 enemies, 80 shots | 0.12 / 0.31 | 0.08 / 0.14 | 16 → 15 |
| 400 enemies, 200 shots | 0.93 / 1.33 | 0.91 / 1.38 | 70 → 61 |
| 400 enemies, 200 shots clustered | 0.32 / 0.37 | 0.40 / 0.68 | 195 → 193 |
| 400 polygon enemies, 8 polygon targets | 0.09 / 0.16 | 0.06 / 0.11 | 4 → 2 |
| 8 visible wormholes | 0.86 / 2.26 | 0.82 / 0.94 | — |

The benchmark uses diamonds with a 16-pixel radius. Their bounding squares include empty corners. An independent check of the seeded encounters confirmed the new counts using absolute center offsets `dx` and `dy` and the same first-hit order.

- Two diamonds overlap when `dx + dy <= 32`.
- A diamond touches an 8-pixel square shot when `max(dx - 4, 0) + max(dy - 4, 0) <= 16`.
- A 32-pixel square touches a shot when `max(dx, dy) <= 20`.

## Combat benchmarks

The additional Chromium samples report milliseconds per pass. Use the same browser and machine when comparing runs. These are measurements, not pass/fail thresholds.

| Sample | Work per pass | Passes per batch |
| --- | --- | ---: |
| `mineLayerMovement` | Update 100 moving mine layers with mine spawning suppressed | 100 |
| `scarabSearch` | Find the nearest pickup for 20 Scarabs among 200 candidates | 10 |
| `beamIntersections` | Check eight charged beams against 200 pickup-sized rectangles | 10 |

The beam sample fixes the attack angles and reports how many rectangles intersect the beams. The search and beam samples isolate geometric work from pickup collection and damage.

## Phase 9 extraction check

Compared with main at `e3b53b4` on Linux x86_64 using Chromium 156.0.8078.79. Both versions ran the same seeded workloads on the same host. Each cell gives median / p95 in milliseconds per pass. The fresh-page comparison alternated revisions in groups of four (main, branch, branch, main) for ten runs each. The warm comparison reused one page per revision after one unmeasured run each, with eight measured runs per revision in reverse order. Every hit count matched the checked-in reference.

| Scene | Main fresh | Phase 9 fresh | Main warm | Phase 9 warm | Hits |
| --- | ---: | ---: | ---: | ---: | ---: |
| 120 × 80 | 0.175 / 0.625 | 0.185 / 1.140 | 0.185 / 0.510 | 0.195 / 0.350 | 15 |
| 400 × 200 | 1.495 / 2.725 | 1.525 / 3.095 | 1.780 / 2.905 | 1.765 / 2.675 | 61 |
| 400 × 200 clustered | 0.620 / 1.015 | 0.630 / 0.880 | 0.745 / 1.045 | 0.705 / 0.990 | 193 |
| 400 × 8 polygons | 0.090 / 0.280 | 0.075 / 0.245 | 0.060 / 0.160 | 0.050 / 0.105 | 2 |
| Eight portals | 1.310 / 2.250 | 1.250 / 2.300 | 1.260 / 2.490 | 1.280 / 2.350 | — |
| Mine movement | 0.003 / 0.029 | 0.003 / 0.032 | 0.002 / 0.005 | 0.002 / 0.007 | — |
| Scarab search | 0.170 / 0.365 | 0.165 / 0.335 | 0.155 / 0.300 | 0.160 / 0.295 | — |
| Beam intersections | 0.065 / 0.230 | 0.085 / 0.225 | 0.050 / 0.235 | 0.065 / 0.160 | 42 |

The fresh-page collision p95 increases did not recur on warm pages. Beam median time increased by about 30% in both comparisons (0.015–0.020 ms). Mine movement p95 increased by 0.002–0.003 ms. Both deserve monitoring against the 10% advisory threshold. The beam sample calls beam geometry directly and bypasses the extracted collision traversal. These comparisons do not establish the cause of the timing differences.
