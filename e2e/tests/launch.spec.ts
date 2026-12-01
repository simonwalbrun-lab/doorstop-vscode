import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as path from 'node:path';
import type { Duplex } from 'node:stream';
import { repo } from '../harness/config.ts';
import { expect, test } from '../harness/fixture.ts';
import { close, launch, normalize, type Run } from '../harness/launch.ts';

async function treeSnapshot(run: Run): Promise<string> {
  const tree = run.window.getByRole('tree', { name: 'Explorer' });
  await expect(tree.getByRole('treeitem').first()).toBeVisible();
  return normalize(run, await tree.ariaSnapshot());
}

/** File names and contents of a folder, for "the committed fixture was not touched". */
function contents(dir: string): Record<string, string> {
  return Object.fromEntries((fs.readdirSync(dir, { recursive: true, withFileTypes: true }))
    .filter(e => e.isFile())
    .map(e => {
      const file = path.join(e.parentPath, e.name);
      return [path.relative(dir, file), fs.readFileSync(file, 'utf-8')];
    }));
}

// Spec 041 FR-001, FR-002
test('a run is a real VS Code whose tree comes from the real Doorstop server', async ({ run }) => {
  const snapshot = await treeSnapshot(run);
  // The root document's row is labelled by its folder name (research R1).
  expect(snapshot).toContain('treeitem "workspace <workspace>/.doorstop.yml');
  for (const doc of ['ARCH', 'EMPTY', 'MD']) {
    expect(snapshot).toContain(`treeitem "${doc} <workspace>/children/${doc}/.doorstop.yml`);
  }
  expect(snapshot.toLowerCase()).not.toContain(path.basename(run.dir).toLowerCase());
});

// Spec 041 FR-003
test('every run starts from a fresh copy and never touches the committed fixture', async () => {
  const fixture = path.join(repo, 'testdata', 'regression');
  const before = contents(fixture);

  const first = await launch('regression');
  try {
    expect(fs.existsSync(path.join(first.workspace, 'REQ-001.yml'))).toBe(true);
    fs.rmSync(path.join(first.workspace, 'REQ-001.yml'));
  } finally {
    await close(first, false);
  }

  const second = await launch('regression');
  try {
    expect(fs.existsSync(path.join(second.workspace, 'REQ-001.yml'))).toBe(true);
    expect(second.dir).not.toBe(first.dir);
  } finally {
    await close(second, false);
  }
  expect(contents(fixture)).toEqual(before);
});

// Spec 041 FR-003
test('fixture names outside testdata or unknown ones are rejected', async () => {
  await expect(launch('../x')).rejects.toThrow(/fixture name "\.\.\/x" must match/);
  await expect(launch('no-such-fixture')).rejects.toThrow(/fixture "no-such-fixture" not found/);
});

// Spec 041 FR-017
test('every outbound HTTP request is refused, and the run still works', async ({}, testInfo) => {
  // A refusing proxy in place of the dead port, so the refusals can be seen: VS Code itself tries the
  // marketplace, its CDN and Chromium's component updater on start-up. (A client that ignores
  // http.proxy is not seen.)
  const outbound: string[] = [];
  const proxy = http.createServer((req, res) => {
    outbound.push(`${req.method} ${req.url}`);
    res.writeHead(502).end();
  });
  proxy.on('connect', (req: http.IncomingMessage, socket: Duplex) => {
    outbound.push(`CONNECT ${req.url}`);
    socket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
  });
  await new Promise<void>(resolve => proxy.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = proxy.address() as AddressInfo;
    const run = await launch('regression', { 'http.proxy': `http://127.0.0.1:${port}` });
    try {
      // The tree is filled by requests to the local server, so http.noProxy keeps it reachable.
      expect(await treeSnapshot(run)).toContain('treeitem "ARCH ');
    } finally {
      await close(run, false);
    }
    await testInfo.attach('refused-outbound.txt', { body: outbound.join('\n'), contentType: 'text/plain' });
    expect(outbound.length, 'http.proxy took effect: VS Code\'s own start-up requests reached the proxy').toBeGreaterThan(0);
    expect(outbound.filter(r => /127\.0\.0\.1|localhost/.test(r)), 'local server traffic bypasses the proxy').toEqual([]);
  } finally {
    proxy.close();
  }
});

// Spec 041 FR-005 (observation values): the run's path never reaches a value, on either OS.
test('normalize replaces every form of the workspace path with <workspace>', () => {
  const win = { workspace: 'C:\\Users\\me\\AppData\\Local\\Temp\\doorstop-e2e-ab12\\workspace' } as Run;
  expect(normalize(win, String.raw`treeitem "ARCH c:\\Users\\me\\AppData\\Local\\Temp\\doorstop-e2e-ab12\\workspace\\children\\ARCH\\.doorstop.yml, has actions":  ARCHc:\Users\me\AppData\Local\Temp\doorstop-e2e-ab12\workspace\children\ARCH\.doorstop.yml`))
    .toBe('treeitem "ARCH <workspace>/children/ARCH/.doorstop.yml, has actions":  ARCH<workspace>/children/ARCH/.doorstop.yml');
  const linux = { workspace: '/tmp/doorstop-e2e-ab12/workspace' } as Run;
  expect(normalize(linux, 'saved /tmp/doorstop-e2e-ab12/workspace/REQ-001.yml\r\nnext')).toBe('saved <workspace>/REQ-001.yml\nnext');
  expect(normalize(linux, 'no path here')).toBe('no path here');
});
