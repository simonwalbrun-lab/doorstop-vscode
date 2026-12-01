// Spec 041: Playwright `test` with a `run` fixture: a ready VS Code per test, closed afterwards.
import { test as base } from '@playwright/test';
import { close, launch, type Run } from './launch.ts';

export const test = base.extend<{ fixture: string; run: Run }>({
  fixture: ['regression', { option: true }],
  run: async ({ fixture }, use, testInfo) => {
    const run = await launch(fixture);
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
