import { performance } from 'node:perf_hooks';

const target = new URL(
  process.env.LOAD_TEST_URL ?? 'http://127.0.0.1:3000/api/v1/courses',
);
if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) {
  throw new Error('LOAD_TEST_URL must target this machine only.');
}

// 15 s at three clients with a 500 ms pause keeps the run below the API's
// global limit of 100 requests/minute, so the measurement reflects latency and
// not the throttler. Raise LOAD_TEST_INTERVAL_MS if the limit is lowered.
const durationMs = 15_000;
const concurrency = 3;
const intervalMs = Number(process.env.LOAD_TEST_INTERVAL_MS ?? 500);
const deadline = Date.now() + durationMs;
const samples = [];
let ok = 0;
let throttled = 0;
let failures = 0;
let completed = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function worker() {
  while (Date.now() < deadline) {
    const started = performance.now();
    try {
      const response = await fetch(target, {
        signal: AbortSignal.timeout(3_000),
      });
      samples.push(performance.now() - started);
      completed += 1;
      if (response.status === 429) {
        throttled += 1;
      } else if (response.ok) {
        ok += 1;
      } else {
        failures += 1;
      }
      await response.body?.cancel();
    } catch {
      failures += 1;
      completed += 1;
    }
    await sleep(intervalMs);
  }
}

await Promise.all(Array.from({ length: concurrency }, worker));
samples.sort((a, b) => a - b);
const percentile = (ratio) =>
  samples.length
    ? Number(samples[Math.ceil(samples.length * ratio) - 1].toFixed(2))
    : null;
const report = {
  target: `${target.origin}${target.pathname}`,
  durationSeconds: durationMs / 1000,
  concurrency,
  intervalMilliseconds: intervalMs,
  completed,
  ok,
  throttled,
  failures,
  p50Milliseconds: percentile(0.5),
  p95Milliseconds: percentile(0.95),
  maxMilliseconds: samples.length
    ? Number(samples[samples.length - 1].toFixed(2))
    : null,
};
console.log(JSON.stringify(report, null, 2));
if (failures > 0) process.exitCode = 1;
