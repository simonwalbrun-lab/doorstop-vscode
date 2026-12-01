// Every saved step script is a regression test (FR-015): e2e/recorded/*.yaml, or the files E2E_SCRIPTS
// names (a glob relative to the repository, e.g. "e2e/runs/*.yaml").
import { test } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { repo } from '../harness/config.ts';
import { replay } from '../harness/script.ts';

const files = fs.globSync(process.env.E2E_SCRIPTS ?? 'e2e/recorded/*.yaml', { cwd: repo }).sort();

for (const file of files) {
  // Spec 041 FR-015
  test(`replay ${file.replaceAll('\\', '/')}`, async ({}, testInfo) => {
    await replay(path.resolve(repo, file), testInfo);
  });
}
