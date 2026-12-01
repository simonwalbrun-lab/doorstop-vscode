// Spec 041: Playwright `test` with a `run` fixture: a ready VS Code per test, closed afterwards.
import { test as base } from '@playwright/test';
import { observe, type Observation } from './api.ts';
import { timeouts } from './config.ts';
import { close, launch, type Run } from './launch.ts';

export const test = base.extend<{ fixture: string; settings: Record<string, unknown>; run: Run }>({
  fixture: ['regression', { option: true }],
  settings: [{}, { option: true }],
  run: async ({ fixture, settings }, use, testInfo) => {
    const run = await launch(fixture, settings);
    await use(run);
    const failed = testInfo.status !== testInfo.expectedStatus;
    if (failed) {
      // Playwright's own screenshot option covers browser pages, not Electron windows.
      const shot = await run.window.screenshot().catch(() => undefined);
      if (shot) {
        await testInfo.attach('failure.png', { body: shot, contentType: 'image/png' });
      }
    }
    await close(run, failed);
  },
});

export { expect } from '@playwright/test';

const steps = new WeakMap<Run, number>();

/**
 * Checks an area: a string must match exactly, a RegExp must match. Like Playwright's own assertions it
 * re-observes until the value matches or `timeouts.settle` passes, because an effect can start after
 * an area looked settled (e.g. a server round trip of ~1 s). A mismatch names the step (counted per
 * run), the expected and the actual value (FR-007). Returns the observed value.
 */
export async function expectObservation(run: Run, observation: Observation, expected: string | RegExp): Promise<string> {
  const step = (steps.get(run) ?? 0) + 1;
  steps.set(run, step);
  const matches = (value: string) => (typeof expected === 'string' ? value === expected : expected.test(value));
  const deadline = Date.now() + timeouts.settle;
  let actual = await observe(run, observation);
  while (!matches(actual) && Date.now() < deadline) {
    await run.window.waitForTimeout(timeouts.settlePoll);
    actual = await observe(run, observation);
  }
  if (!matches(actual)) {
    throw new Error(`step ${step} (${observation.area}): expected\n${String(expected)}\nactual\n${actual}`);
  }
  return actual;
}
