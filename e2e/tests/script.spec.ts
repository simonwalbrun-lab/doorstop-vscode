// Step scripts without VS Code: read, write, validate, compare (contracts/step-script.md).
import { expect, test } from '@playwright/test';
import { firstDifference, parseScript, stringifyScript, type StepScript } from '../harness/script.ts';

const script: StepScript = {
  version: 1,
  fixture: 'regression',
  steps: [
    {
      action: { kind: 'tree.contextMenu', path: ['workspace'], entry: 'Doorstop: Add Item' },
      observations: [
        { area: 'tree', check: true, value: 'workspace <workspace>/.doorstop.yml [expanded]\n  Text REQ-001\n' },
        { area: 'file', path: 'REQ-011.yml', check: false, value: 'active: true\ntext: |\n  two\n  lines\n' },
      ],
    },
    { action: { kind: 'command.run', id: 'doorstop.review' }, error: 'target not found: quick pick', observations: [] },
  ],
  findings: [{ description: 'tree keeps REQ-011', checks: ['s1.o1'] }],
};

// Spec 041 FR-011
test('a script survives write and read unchanged, multi-line values as block scalars', () => {
  const text = stringifyScript(script);
  expect(text).toContain('value: |');
  expect(text).toContain('action: { kind: tree.contextMenu, path: [ workspace ], entry: "Doorstop: Add Item" }');
  expect(parseScript(text, 'x.yaml')).toEqual(script);
});

// Spec 041 FR-013
test('an observation without check is information', () => {
  const parsed = parseScript('version: 1\nfixture: regression\nsteps:\n  - observations:\n      - area: tree\n        value: x\n', 'x.yaml');
  expect(parsed.steps[0].observations[0].check).toBe(false);
});

// Spec 041 FR-014
test('only differences in checks count, and the first one is reported', () => {
  const step = script.steps[0];
  expect(firstDifference(step, [step.observations[0].value, 'other file content'])).toBeUndefined();
  expect(firstDifference(step, ['other tree', 'other file content'])).toBe(0);
});

// Spec 041 FR-011
test('an invalid script is refused with file and line', () => {
  const head = 'version: 1\nfixture: regression\n';
  const refuse = (text: string) => expect(() => parseScript(text, 'bad.yaml'));
  refuse('version: 2\nfixture: regression\nsteps: []\n').toThrow(/^bad\.yaml:1: version must be 1/);
  refuse('version: 1\nfixture: ../x\nsteps: []\n').toThrow(/^bad\.yaml:2: fixture name "\.\.\/x" must match/);
  refuse(`${head}steps:\n  - action: { kind: tree.fly }\n    observations: []\n`).toThrow(/^bad\.yaml:4: steps\[1\]\.action: unknown kind "tree\.fly"/);
  refuse(`${head}steps: []\nfindings:\n  - description: d\n    checks: [s0.o1]\n`).toThrow(/^bad\.yaml:6: findings\[1\]: "s0\.o1" is not an observation of this script/);
  refuse(`${head}steps: [\n`).toThrow(/^bad\.yaml:\d+: /);
});
