// Spec 041 US2: an MCP server (stdio) that lets an AI agent explore the extension through exactly the
// actions and observations the scripted tests use (FR-009), recording the run as a step script as it
// goes (FR-011, FR-013). contracts/mcp-tools.md. Run: node e2e/mcp/server.ts --fixture <name> [--goal "<text>"]
// No MCP SDK: four JSON-RPC methods over newline-delimited stdio (research R7).
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import { parseArgs } from 'node:util';
import { observe, perform, signatures, validateAction, validateObservation } from '../harness/api.ts';
import { repo } from '../harness/config.ts';
import globalSetup from '../harness/globalSetup.ts';
import { close, fixturePath, launch, type Run } from '../harness/launch.ts';
import { observationAt, writeScript, type Step, type StepScript } from '../harness/script.ts';

console.log = console.error; // stdout carries JSON-RPC only; downloads and the harness log to stderr

const { values } = parseArgs({ options: { fixture: { type: 'string' }, goal: { type: 'string' } } });
const fixture = values.fixture ?? '';
fixturePath(fixture); // a bad or missing --fixture fails here, before any client talks to us
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15); // yyyyMMdd-HHmmss
const file = path.join(repo, 'e2e', 'runs', `${stamp}-${fixture}.yaml`);
fs.mkdirSync(path.dirname(file), { recursive: true });
const script: StepScript = {
  version: 1,
  fixture,
  ...(values.goal ? { goal: values.goal } : {}),
  recorded: { at: new Date().toISOString() },
  steps: [],
  findings: [],
};
writeScript(file, script);
console.error(`step script: ${file}`);

let run: Run | undefined;
let ended: string | undefined;

/** Bad tool input: an error result, nothing recorded. */
class InputError extends Error {}

async function ready(): Promise<Run> {
  if (ended) {
    throw new InputError(`run ended: ${ended}`);
  }
  if (!run) {
    if (!process.env.E2E_VSCODE_EXE) {
      await globalSetup(); // started on its own, not from the test runner
    }
    run = await launch(fixture); // on the first tool call, so the MCP handshake stays fast
  }
  return run;
}

function shape<T>(check: () => T): T {
  try {
    return check();
  } catch (error) {
    throw new InputError((error as Error).message);
  }
}

const tools: Record<string, (args: Record<string, unknown>) => Promise<Record<string, unknown>>> = {
  async act(args) {
    const action = shape(() => validateAction(args.action));
    const current = await ready();
    const step: Step = { action, observations: [] };
    try {
      await perform(current, action);
    } catch (error) {
      const message = (error as Error).message;
      if (message.startsWith('not allowed:')) {
        throw new InputError(message);
      }
      step.error = message;
      if (message.startsWith('crashed:')) {
        ended = message;
      }
    }
    script.steps.push(step);
    writeScript(file, script);
    return { step: script.steps.length, ok: step.error === undefined, ...(step.error ? { error: step.error } : {}) };
  },

  async observe(args) {
    const observation = shape(() => validateObservation(args.observation));
    const current = await ready();
    const value = await observe(current, observation).catch((error: Error) => {
      if (error.message.startsWith('crashed:')) {
        ended = error.message;
      }
      throw new InputError(error.message);
    });
    if (script.steps.length === 0) {
      script.steps.push({ observations: [] }); // observations before the first action: a step without one
    }
    const step = script.steps[script.steps.length - 1];
    step.observations.push({ ...observation, check: false, value });
    writeScript(file, script);
    return { ref: `s${script.steps.length}.o${step.observations.length}`, value };
  },

  async report_finding(args) {
    const { description, checks } = args;
    if (typeof description !== 'string' || description.trim() === '' || !Array.isArray(checks) || checks.length === 0) {
      throw new InputError('report_finding needs a description and at least one observation ref in checks');
    }
    const observations = checks.map(ref => {
      const observation = typeof ref === 'string' ? observationAt(script, ref) : undefined;
      if (!observation) {
        throw new InputError(`"${String(ref)}" is not an observation of this run`);
      }
      return observation;
    });
    for (const observation of observations) {
      observation.check = true;
    }
    script.findings = [...(script.findings ?? []), { description, checks: checks as string[] }];
    writeScript(file, script);
    const lastStep = Math.max(...(checks as string[]).map(ref => Number(/^s(\d+)/.exec(ref)?.[1])));
    return { finding: script.findings.length, steps: `1-${lastStep}` };
  },
};

const toolList = [
  {
    name: 'act',
    description: `Performs one user action in VS Code and records it as a new step. Actions: ${signatures('actions').join('; ')}.`,
    inputSchema: { type: 'object', properties: { action: { type: 'object', description: 'e.g. {"kind":"tree.expand","path":["workspace"]}' } }, required: ['action'] },
  },
  {
    name: 'observe',
    description: `Reads what the user sees in one area (or a file of the workspace) once it has settled, and records it in the current step. Areas: ${signatures('observations').join('; ')}. Effects of an action can land a moment later: observe again until the value is stable before you rely on it.`,
    inputSchema: { type: 'object', properties: { observation: { type: 'object', description: 'e.g. {"area":"file","path":"REQ-001.yml"}' } }, required: ['observation'] },
  },
  {
    name: 'report_finding',
    description: 'Reports behaviour you judge wrong. checks lists the observation refs (e.g. "s3.o2") the finding rests on; they become the checks a replay compares.',
    inputSchema: {
      type: 'object',
      properties: { description: { type: 'string' }, checks: { type: 'array', items: { type: 'string' }, minItems: 1 } },
      required: ['description', 'checks'],
    },
  },
];

const send = (message: Record<string, unknown>) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

async function handle(line: string): Promise<void> {
  if (line.trim() === '') {
    return;
  }
  let message: { id?: number | string; method?: string; params?: Record<string, unknown> };
  try {
    message = JSON.parse(line) as typeof message;
  } catch {
    send({ id: null, error: { code: -32700, message: 'parse error' } });
    return;
  }
  const { id, method, params = {} } = message;
  if (id === undefined) {
    return; // a notification (notifications/initialized, cancellations): nothing to answer
  }
  switch (method) {
    case 'initialize':
      send({ id, result: { protocolVersion: params.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'doorstop-e2e', version: '1.0.0' } } });
      return;
    case 'ping':
      send({ id, result: {} });
      return;
    case 'tools/list':
      send({ id, result: { tools: toolList } });
      return;
    case 'tools/call': {
      const tool = tools[String(params.name)];
      try {
        if (!tool) {
          throw new InputError(`unknown tool ${String(params.name)}`);
        }
        const result = await tool((params.arguments ?? {}) as Record<string, unknown>);
        send({ id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } });
      } catch (error) {
        send({ id, result: { content: [{ type: 'text', text: (error as Error).message }], isError: true } });
      }
      return;
    }
    default:
      send({ id, error: { code: -32601, message: `method not found: ${String(method)}` } });
  }
}

let stopping: Promise<void> | undefined;
function shutdown(): Promise<void> {
  stopping ??= (async () => {
    writeScript(file, script);
    if (run) {
      await close(run, false);
    }
    process.exit(0);
  })();
  return stopping;
}

// One request at a time: tool calls drive one VS Code window.
let queue = Promise.resolve();
readline.createInterface({ input: process.stdin })
  .on('line', line => { queue = queue.then(() => handle(line)); })
  .on('close', () => { queue = queue.then(shutdown); });
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
