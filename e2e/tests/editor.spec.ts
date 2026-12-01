import { perform } from '../harness/api.ts';
import { expectObservation, test } from '../harness/fixture.ts';

// Spec 041 FR-004, FR-005, FR-008
test('typing into an item file and saving changes the file on disk', async ({ run }) => {
  await perform(run, { kind: 'editor.open', path: 'REQ-002.yml' });
  await expectObservation(run, { area: 'editor' }, /^ {2}The system shall have minimal text\.$/m);
  // Line 10 is "  The system shall have minimal text." (37 characters): type at its end.
  await perform(run, { kind: 'editor.type', line: 10, column: 38, text: ' Edited.' });
  await expectObservation(run, { area: 'editor' }, /^ {2}The system shall have minimal text\. Edited\.$/m);
  await perform(run, { kind: 'editor.save' });
  await expectObservation(run, { area: 'file', path: 'REQ-002.yml' }, /^ {2}The system shall have minimal text\. Edited\.$/m);
});
