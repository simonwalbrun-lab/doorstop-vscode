import { perform } from '../harness/api.ts';
import { expectObservation, test } from '../harness/fixture.ts';

// Spec 041 FR-004, FR-005, FR-008
test('the Document View shows a document and saves an edit to the item file', async ({ run }) => {
  // Spec 019's Document View is a text editor (doorstop-document scheme), not a webview.
  await perform(run, { kind: 'tree.contextMenu', path: ['workspace'], entry: 'Open as document' });
  await expectObservation(run, { area: 'editor' }, /^# REQ-001$[\s\S]*^## REQ-002$[\s\S]*^## REQ-003$/m);
  // Line 11 is REQ-002's text "The system shall have minimal text." (35 characters).
  await perform(run, { kind: 'editor.type', line: 11, column: 36, text: ' Edited in view.' });
  await perform(run, { kind: 'editor.save' });
  await expectObservation(run, { area: 'file', path: 'REQ-002.yml' }, /^ {2}The system shall have minimal text\. Edited in view\.$/m);
});
