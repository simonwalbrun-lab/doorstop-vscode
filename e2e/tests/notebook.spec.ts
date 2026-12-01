import { perform } from '../harness/api.ts';
import { expectObservation, test } from '../harness/fixture.ts';

// Spec 041 FR-004, FR-005, FR-008
test('a filter notebook cell lists the items its filter matches', async ({ run }) => {
  await perform(run, { kind: 'command.run', id: 'doorstop.newFilterNotebook' });
  // Cell 0 is the explanation (Markdown); cell 1 is the first filter.
  await perform(run, { kind: 'notebook.editCell', cell: 1, text: 'uid == "REQ-001"' });
  await perform(run, { kind: 'notebook.runCell', cell: 1 });
  // REQ-001, and no other REQ item.
  await expectObservation(run, { area: 'notebookOutput' }, /^(?![\s\S]*REQ-0(0[2-9]|10))[\s\S]*1 item matched[\s\S]*REQ-001/);
});
