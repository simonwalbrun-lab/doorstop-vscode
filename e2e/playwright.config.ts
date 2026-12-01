import { defineConfig } from '@playwright/test';

// Spec 041: one VS Code at a time, no retries (Constitution VI: a flaky test is fixed, not retried).
export default defineConfig({
  testDir: 'tests',
  globalSetup: './harness/globalSetup.ts',
  workers: 1,
  retries: 0,
  fullyParallel: false,
  timeout: 5 * 60_000,
  // In CI the github reporter turns failures into job annotations, readable without downloading logs.
  reporter: [...(process.env.CI ? [['github'] as const] : []), ['list'], ['html', { open: 'never', outputFolder: '../playwright-report' }]],
  outputDir: '../test-results',
  use: {
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
