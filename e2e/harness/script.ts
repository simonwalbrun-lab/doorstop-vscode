// Spec 041: step scripts (YAML, version 1) and their replay. contracts/step-script.md, data-model.md.
import type { TestInfo } from '@playwright/test';
import * as fs from 'node:fs';
import YAML, { isMap, isScalar, LineCounter, visit } from 'yaml';
import { observe, observeUntil, perform, validateAction, validateObservation, type Action, type Observation } from './api.ts';
import { close, fixturePath, launch } from './launch.ts';

export type RecordedObservation = Observation & { check: boolean; value: string };
export interface Step { action?: Action; error?: string; observations: RecordedObservation[] }
export interface Finding { description: string; checks: string[] }
export interface StepScript {
  version: 1;
  fixture: string;
  goal?: string;
  recorded?: Record<string, string>; // information only, never compared
  steps: Step[];
  findings?: Finding[];
}

export const REF = /^s(\d+)\.o(\d+)$/;

/** The observation a ref like "s2.o1" names (both 1-based), or undefined. */
export function observationAt(script: StepScript, ref: string): RecordedObservation | undefined {
  const match = REF.exec(ref);
  return match ? script.steps[Number(match[1]) - 1]?.observations[Number(match[2]) - 1] : undefined;
}

export function readScript(file: string): StepScript {
  return parseScript(fs.readFileSync(file, 'utf-8'), file);
}

/** Parses and validates a script; the first problem throws "<file>:<line>: <message>". */
export function parseScript(text: string, file: string): StepScript {
  const lineCounter = new LineCounter();
  const doc = YAML.parseDocument(text, { lineCounter });
  if (doc.errors.length > 0) {
    const error = doc.errors[0];
    throw new Error(`${file}:${error.linePos?.[0].line ?? 1}: ${error.message.split('\n')[0]}`);
  }
  // The line of the closest node on `at` that exists.
  const fail = (at: (string | number)[], message: string): Error => {
    for (let n = at.length; n > 0; n--) {
      const node = doc.getIn(at.slice(0, n), true) as { range?: [number, number, number] } | undefined;
      if (node?.range) {
        return new Error(`${file}:${lineCounter.linePos(node.range[0]).line}: ${message}`);
      }
    }
    return new Error(`${file}:1: ${message}`);
  };
  const data = doc.toJS() as Record<string, unknown> | null;
  if (typeof data !== 'object' || data === null) {
    throw fail([], 'a step script is a YAML mapping');
  }
  if (data.version !== 1) {
    throw fail(['version'], 'version must be 1');
  }
  try {
    fixturePath(String(data.fixture));
  } catch (error) {
    throw fail(['fixture'], (error as Error).message);
  }
  if (data.goal !== undefined && typeof data.goal !== 'string') {
    throw fail(['goal'], 'goal must be text');
  }
  if (!Array.isArray(data.steps)) {
    throw fail(['steps'], 'steps must be a list');
  }
  const steps = (data.steps as Record<string, unknown>[]).map((step, i): Step => {
    const where = `steps[${i + 1}]`;
    let action: Action | undefined;
    if (step.action !== undefined) {
      try {
        action = validateAction(step.action);
      } catch (error) {
        throw fail(['steps', i, 'action'], `${where}.action: ${(error as Error).message}`);
      }
    }
    if (step.error !== undefined && typeof step.error !== 'string') {
      throw fail(['steps', i, 'error'], `${where}.error must be text`);
    }
    const observations = (step.observations ?? []) as Record<string, unknown>[];
    if (!Array.isArray(observations)) {
      throw fail(['steps', i, 'observations'], `${where}.observations must be a list`);
    }
    return {
      ...(action ? { action } : {}),
      ...(step.error !== undefined ? { error: step.error as string } : {}),
      observations: observations.map((o, j): RecordedObservation => {
        try {
          validateObservation(o, ['check', 'value']);
        } catch (error) {
          throw fail(['steps', i, 'observations', j], `${where}.observations[${j + 1}]: ${(error as Error).message}`);
        }
        if (o.check !== undefined && typeof o.check !== 'boolean' || typeof o.value !== 'string') {
          throw fail(['steps', i, 'observations', j], `${where}.observations[${j + 1}]: check must be true/false, value text`);
        }
        return { ...(o as Observation), check: o.check === true, value: o.value };
      }),
    };
  });
  const script: StepScript = {
    version: 1,
    fixture: data.fixture as string,
    ...(data.goal !== undefined ? { goal: data.goal } : {}),
    ...(data.recorded !== undefined ? { recorded: data.recorded as Record<string, string> } : {}),
    steps,
  };
  if (data.findings !== undefined) {
    if (!Array.isArray(data.findings)) {
      throw fail(['findings'], 'findings must be a list');
    }
    script.findings = (data.findings as Record<string, unknown>[]).map((f, i): Finding => {
      const where = `findings[${i + 1}]`;
      if (typeof f.description !== 'string' || !Array.isArray(f.checks) || f.checks.length === 0) {
        throw fail(['findings', i], `${where}: needs a description and at least one check`);
      }
      for (const ref of f.checks as unknown[]) {
        if (typeof ref !== 'string' || !observationAt(script, ref)) {
          throw fail(['findings', i, 'checks'], `${where}: "${String(ref)}" is not an observation of this script`);
        }
      }
      return { description: f.description, checks: f.checks as string[] };
    });
  }
  return script;
}

/** YAML with one-line actions and multi-line values as `|` block scalars. */
export function stringifyScript(script: StepScript): string {
  const doc = new YAML.Document(script);
  visit(doc, {
    Pair(_, pair) {
      if (isScalar(pair.key) && pair.key.value === 'action' && isMap(pair.value)) {
        pair.value.flow = true;
      }
    },
  });
  return doc.toString({ blockQuote: 'literal', lineWidth: 0 });
}

/** Written next to the file and renamed, so a reader (or an aborted run) never sees half a script. */
export function writeScript(file: string, script: StepScript): void {
  fs.writeFileSync(`${file}.tmp`, stringifyScript(script));
  fs.renameSync(`${file}.tmp`, file);
}

/** Index of the first `check: true` observation whose value differs from `actual`, or undefined. */
export function firstDifference(step: Step, actual: string[]): number | undefined {
  const index = step.observations.findIndex((o, i) => o.check && o.value !== actual[i]);
  return index < 0 ? undefined : index;
}

/**
 * Replays a script from its fixture (contracts/step-script.md "Replay"): actions must behave as
 * recorded, `check: true` observations must reach their recorded value. Throws on the first
 * difference. The replay's own script (actual values) is attached to the test.
 */
export async function replay(file: string, testInfo?: TestInfo): Promise<StepScript> {
  const script = readScript(file);
  const actual: StepScript = { version: 1, fixture: script.fixture, recorded: { at: new Date().toISOString(), replayOf: file }, steps: [] };
  const run = await launch(script.fixture);
  let failed = true;
  try {
    for (const [i, step] of script.steps.entries()) {
      const n = i + 1;
      const now: Step = { ...(step.action ? { action: step.action } : {}), observations: [] };
      actual.steps.push(now);
      if (step.action) {
        const error = await perform(run, step.action).then(() => undefined, (e: Error) => e.message);
        if (error !== undefined) {
          now.error = error;
        }
        if (error !== step.error) {
          throw new Error(step.error === undefined ? `step ${n}: the action failed: ${error}`
            : error === undefined ? `step ${n}: recorded error "${step.error}", but the action succeeded`
              : `step ${n}: recorded error "${step.error}", now "${error}"`);
        }
      }
      for (const [j, recorded] of step.observations.entries()) {
        const { check, value, ...observation } = recorded;
        const read = check
          ? observeUntil(run, observation as Observation, v => v === value)
          : observe(run, observation as Observation);
        const actualValue = await read.catch((e: Error) => `<${e.message}>`);
        now.observations.push({ ...(observation as Observation), check, value: actualValue });
        if (firstDifference({ observations: [recorded] }, [actualValue]) !== undefined) {
          throw new Error(`step ${n}, s${n}.o${j + 1} (${recorded.area}): recorded value differs from actual value\n--- recorded\n${value}\n+++ actual\n${actualValue}`);
        }
      }
    }
    failed = false;
    return actual;
  } finally {
    await testInfo?.attach('actual.yaml', { body: stringifyScript(actual), contentType: 'text/yaml' });
    if (failed) {
      const shot = await run.window.screenshot().catch(() => undefined);
      if (shot) {
        await testInfo?.attach('failure.png', { body: shot, contentType: 'image/png' });
      }
    }
    // Always removed: a replay can fail on purpose (replay.spec.ts), and the attachments tell the rest.
    await close(run, false);
  }
}
