import { observe, perform } from '../harness/api.ts';
import { expect, expectObservation, test } from '../harness/fixture.ts';

// Spec 041 FR-004, FR-005, FR-008
test('the tree context menu adds an item, which shows in the tree and on disk', async ({ run }) => {
  await perform(run, { kind: 'tree.expand', path: ['workspace'] });
  await perform(run, { kind: 'tree.select', path: ['workspace', 'REQ-001'] });
  await perform(run, { kind: 'tree.contextMenu', path: ['workspace'] });
  await expectObservation(run, { area: 'menu' }, /menuitem "Doorstop: Add Item"/);
  await perform(run, { kind: 'menu.pick', entry: 'Doorstop: Add Item' });

  await expectObservation(run, { area: 'file', path: 'REQ-011.yml' }, /^active: true$/m);
  await perform(run, { kind: 'tree.expand', path: ['workspace'] });
  await expectObservation(run, { area: 'tree' }, /^ {4}Unnamed requirement REQ-011( \[selected\])?$/m);
});

// Spec 041 FR-006
test('an observation is only returned once its area has settled', async ({ run }) => {
  await perform(run, { kind: 'tree.expand', path: ['workspace'] });
  // Straight after the action, with no wait: the value is the expanded tree, and stays so.
  const first = await observe(run, { area: 'tree' });
  expect(first).toMatch(/^workspace <workspace>\/\.doorstop\.yml \[expanded\]/m);
  expect(await observe(run, { area: 'tree' })).toBe(first);
});

// Spec 041 FR-007
test('a failed check names the step, the expected and the actual value', async ({ run }) => {
  await expectObservation(run, { area: 'file', path: 'REQ-002.yml' }, /^level: 1.1$/m);
  const error = await expectObservation(run, { area: 'file', path: 'REQ-002.yml' }, 'not the content').catch((e: Error) => e);
  expect(error).toBeInstanceOf(Error);
  const message = (error as Error).message;
  expect(message).toContain('step 2 (file): expected\nnot the content\nactual\n');
  expect(message).toContain('The system shall have minimal text.');
});
