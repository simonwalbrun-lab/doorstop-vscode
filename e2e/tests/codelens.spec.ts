import { perform } from '../harness/api.ts';
import { expectObservation, test } from '../harness/fixture.ts';

// Spec 041 FR-004, FR-005, FR-008
test('a CodeLens of the Document View reviews an item', async ({ run }) => {
  await expectObservation(run, { area: 'file', path: 'REQ-002.yml' }, /^reviewed: null$/m);
  await perform(run, { kind: 'tree.contextMenu', path: ['workspace'], entry: 'Open as document' });
  // One lens line per item; REQ-002's sits above its separator line.
  const lenses = await expectObservation(run, { area: 'codelens' }, /^REQ-002 \| Open item \| (Do )?Review \| Derive \| Link\.\.\. \| no links \| \+ New item below$/m);
  const title = /^REQ-002 \| Open item \| (Do Review|Review) /m.exec(lenses)?.[1] ?? 'Review';
  const editor = await expectObservation(run, { area: 'editor' }, /^<!-- REQ-002 · 1\.1 · item separator\. keep this line -->$/m);
  const line = editor.split('\n').findIndex(l => l.startsWith('<!-- REQ-002 ')) + 1;

  await perform(run, { kind: 'codelens.click', title, line });
  await expectObservation(run, { area: 'file', path: 'REQ-002.yml' }, /^reviewed: (?!null)\S+$/m);
});
