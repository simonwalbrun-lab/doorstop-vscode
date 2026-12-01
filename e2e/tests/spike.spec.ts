// Spec 041 T005 spike: can Playwright's Electron driver run VS Code with the extension and the
// real Doorstop server, and read the Doorstop tree? Removed once launch.spec.ts (T008/T009) covers it.
import { _electron, expect, test } from '@playwright/test';
import { downloadAndUnzipVSCode, resolveCliArgsFromVSCodeExecutablePath } from '@vscode/test-electron';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const repo = path.resolve(__dirname, '..', '..');
const version = process.env.E2E_VSCODE_VERSION ?? 'stable';
const python = process.env.E2E_PYTHON;

test('spike: launch VS Code, server ready, read tree', async ({}, testInfo) => {
  expect(python, 'set E2E_PYTHON to an interpreter with doorstop-vscode-server installed').toBeTruthy();
  const timings: Record<string, number> = {};
  const time = async <T>(label: string, fn: () => T | Promise<T>): Promise<T> => {
    const start = Date.now();
    try {
      return await fn();
    } finally {
      timings[label] = Date.now() - start;
    }
  };

  const exe = await time('download', () => downloadAndUnzipVSCode(version));

  // Python extension, installed once into a cache (spec 029: the server only starts with its interpreter).
  const cache = path.join(repo, 'e2e', '.cache', `extensions-${version}`);
  if (!fs.existsSync(cache)) {
    const [cli, ...cliArgs] = resolveCliArgsFromVSCodeExecutablePath(exe);
    const ownArgs = cliArgs.filter(a => !a.startsWith('--extensions-dir') && !a.startsWith('--user-data-dir'));
    const result = await time('installPython', () => spawnSync(cli, [...ownArgs, '--extensions-dir', cache, '--install-extension', 'ms-python.python@2026.10.0'], {
      encoding: 'utf-8', shell: process.platform === 'win32',
    }));
    console.log(result.stdout, result.stderr);
    expect(result.status, 'installing ms-python.python failed').toBe(0);
    // Pack members only (not extensionDependencies); 140 MB the server start does not need.
    const removed = spawnSync(cli, [...ownArgs, '--extensions-dir', cache,
      '--uninstall-extension', 'ms-python.vscode-pylance', '--uninstall-extension', 'ms-python.debugpy'], {
      encoding: 'utf-8', shell: process.platform === 'win32',
    });
    console.log(removed.stdout, removed.stderr);
    expect(removed.status, 'removing pylance/debugpy failed').toBe(0);
    // Uninstall only marks folders in .obsolete (VS Code deletes them on its next start); delete them
    // now so every run does not copy them.
    const obsolete = path.join(cache, '.obsolete');
    if (fs.existsSync(obsolete)) {
      for (const name of Object.keys(JSON.parse(fs.readFileSync(obsolete, 'utf-8')) as Record<string, boolean>)) {
        fs.rmSync(path.join(cache, name), { recursive: true, force: true });
      }
      fs.rmSync(obsolete);
    }
  }
  console.log('cached extensions:', fs.readdirSync(cache).filter(n => !n.endsWith('.json')));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doorstop-e2e-'));
  const workspace = path.join(dir, 'workspace');
  const userData = path.join(dir, 'user-data');
  const extensions = path.join(dir, 'extensions');
  fs.cpSync(path.join(repo, 'testdata', 'regression'), workspace, { recursive: true });
  await time('copyExtensions', () => fs.cpSync(cache, extensions, { recursive: true }));
  fs.mkdirSync(path.join(userData, 'User'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'User', 'settings.json'), JSON.stringify({
    'python.defaultInterpreterPath': python,
    'workbench.startupEditor': 'none',
    'update.mode': 'none',
    'extensions.autoUpdate': false,
    'extensions.autoCheckUpdates': false,
    'telemetry.telemetryLevel': 'off',
    'window.menuStyle': 'custom',
  }, null, 2));

  // Inherited VS Code variables (e.g. when started from a VS Code terminal) would attach to that instance.
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([k]) => !k.startsWith('VSCODE_') && k !== 'ELECTRON_RUN_AS_NODE')) as Record<string, string>;

  const args = [
    `--extensionDevelopmentPath=${repo}`,
    `--user-data-dir=${userData}`,
    `--extensions-dir=${extensions}`,
    '--locale=en',
    '--disable-workspace-trust',
    '--skip-welcome',
    '--skip-release-notes',
    '--disable-telemetry',
    '--disable-updates',
    '--use-inmemory-secretstorage',
    ...(process.platform === 'linux' ? (process.env.E2E_LINUX_ARGS ?? '').split(' ').filter(Boolean) : []),
    workspace,
  ];
  console.log('args:', args.join(' '));

  const app = await time('launch', () => _electron.launch({ executablePath: exe, args, env, timeout: 60_000 }));
  try {
    const window = await time('firstWindow', () => app.firstWindow());
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1280, 800));

    await time('serverReady', () => expect(window.getByText('Doorstop server is ready.', { exact: true })).toBeVisible({ timeout: 120_000 }));
    await window.locator('.activitybar [aria-label^="Doorstop"]').first().click();

    const trees = window.locator('.part.sidebar [role="tree"]');
    await expect(trees.first()).toBeVisible({ timeout: 10_000 });
    console.log('sidebar trees:', await trees.evaluateAll(els => els.map(e => e.getAttribute('aria-label'))));
    const tree = window.getByRole('tree', { name: 'Explorer' });
    await expect(tree.getByRole('treeitem').first()).toBeVisible({ timeout: 30_000 });
    const snapshot = await tree.ariaSnapshot();
    console.log('tree snapshot:\n' + snapshot);
    // The root document is labelled by its folder name ("workspace"), not its prefix.
    expect(snapshot).toContain('treeitem "workspace ');
    expect(snapshot).toContain('treeitem "ARCH ');
    await testInfo.attach('tree.aria.yaml', { body: snapshot, contentType: 'text/yaml' });
  } catch (error) {
    const window = app.windows()[0];
    if (window) {
      await testInfo.attach('failure.png', { body: await window.screenshot(), contentType: 'image/png' });
    }
    throw error;
  } finally {
    console.log('timings (ms):', JSON.stringify(timings));
    await app.close();
    // Spike measurement: how long until every process has let go of the run folder?
    const closedAt = Date.now();
    for (;;) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
        console.log(`run folder removed ${Date.now() - closedAt} ms after close`);
        break;
      } catch (error) {
        if (Date.now() - closedAt > 90_000) {
          throw error;
        }
        const py = process.platform === 'win32'
          ? spawnSync('tasklist', ['/FI', 'IMAGENAME eq python.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf-8' }).stdout.trim()
          : '';
        console.log(`${Date.now() - closedAt} ms: still locked; python processes: ${py.split('\n').filter(l => l.includes('python')).length}`);
        await new Promise(resolve => setTimeout(resolve, 2_000));
      }
    }
  }
});
