// Replay of a recorded step script against the real UI (contracts/step-script.md "Replay").
import { expect, test } from '@playwright/test';
import * as path from 'node:path';
import { repo } from '../harness/config.ts';
import { readScript, replay, writeScript, type StepScript } from '../harness/script.ts';

const sample = path.join(repo, 'e2e', 'recorded', 'add-item.yaml');

/** A copy of the sample with one change, in this test's output folder. */
function variant(name: string, change: (script: StepScript) => void): string {
  const script = readScript(sample);
  change(script);
  const file = test.info().outputPath(`${name}.yaml`);
  writeScript(file, script);
  return file;
}

function observationRefs(script: StepScript, check: boolean): { step: number; index: number }[] {
  return script.steps.flatMap((s, step) => s.observations.map((o, index) => ({ step, index, check: o.check })))
    .filter(o => o.check === check);
}

// Spec 041 FR-012
test('the unchanged sample replays green', async ({}, testInfo) => {
  await replay(sample, testInfo);
});

// Spec 041 FR-014
test('a changed check fails and names the step, the recorded and the actual value', async ({}, testInfo) => {
  const file = variant('changed-check', script => {
    const { step, index } = observationRefs(script, true)[0];
    script.steps[step].observations[index].value += 'changed by the test';
  });
  await expect(replay(file, testInfo)).rejects.toThrow(/^step \d+, s\d+\.o\d+ \(\w+\): recorded value differs from actual value\n--- recorded\n[\s\S]*changed by the test\n\+\+\+ actual\n/);
});

// Spec 041 FR-014
test('a changed information value does not fail the replay', async ({}, testInfo) => {
  const file = variant('changed-info', script => {
    const { step, index } = observationRefs(script, false)[0];
    script.steps[step].observations[index].value = 'anything';
  });
  await replay(file, testInfo);
});

// Spec 041 FR-014
test('an action whose target is gone fails with target not found', async ({}, testInfo) => {
  const file = variant('renamed-target', script => {
    const step = script.steps.find(s => s.action?.kind === 'tree.contextMenu');
    if (step?.action?.kind !== 'tree.contextMenu') {
      throw new Error('the sample has no context menu step');
    }
    step.action.entry = 'Doorstop: No Such Entry';
  });
  await expect(replay(file, testInfo)).rejects.toThrow(/^step \d+: the action failed: target not found: menu entry "Doorstop: No Such Entry"/);
});

// Spec 041 FR-014
test('an action recorded as failed that now succeeds fails the replay', async ({}, testInfo) => {
  const file = variant('error-now-succeeds', script => {
    script.steps[0].error = 'target not found: something';
  });
  await expect(replay(file, testInfo)).rejects.toThrow(/^step 1: recorded error "target not found: something", but the action succeeded/);
});
