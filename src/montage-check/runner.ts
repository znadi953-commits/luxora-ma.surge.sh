/* A mocha-shaped runner, in ~140 lines, for the browser.
 *
 * mocha (mochajs/mocha) is the reference here, and its idea is small enough to take: `describe`
 * groups, `it` cases, hooks (`before` / `beforeEach` / `afterEach` / `after`), a timeout per case,
 * `.skip`, and a reporter that prints one line per case with a tick, a cross or a dot. What is NOT
 * taken is the package: mocha is a Node tool — `fs`, `vm`, file globbing, worker processes, a dozen
 * reporters — and it expects to be pointed at files on a disk. None of that survives in a tab, and
 * none of it is the part a montage needs.
 *
 * So: the vocabulary and the protocol are mocha's, the engine is this file. A case is a function
 * that may be async, fails by throwing, may call `this.timeout(ms)`, and the run returns one result
 * per case in declaration order — the same contract, so a mocha spec reads like ours.
 *
 * Deliberately absent: `only`, retries, parallel runs, `--grep`, the TAP and JSON reporters. A suite
 * of sixteen cases that runs in a third of a second does not need them.
 */

export type Fn = (this: TestContext) => void | Promise<void>;

export type TestContext = {
  /** how long this case may take, in milliseconds */
  timeout: (ms: number) => void;
  /** gives up on this case without failing it — mocha's `this.skip()`, for a measurement the
   *  browser cannot make (a frame from another origin, a file it refused to decode) */
  skip: () => never;
  /** the case's own name, for a message */
  title: string;
};

export type Node = {
  kind: "root" | "suite" | "test";
  title: string;
  fn?: Fn;
  children: Node[];
  before: Fn[];
  after: Fn[];
  beforeEach: Fn[];
  afterEach: Fn[];
  /** `it("…")` with no body: pending, not passed */
  pending?: boolean;
};

export type Result = {
  /** "the timeline › it lasts at least a tenth of a second" */
  full: string;
  title: string;
  depth: number;
  state: "passed" | "failed" | "pending";
  ms: number;
  /** what a failure carries, or why a case is pending */
  message?: string;
  /** anything the case wanted to say besides pass/fail */
  notes?: string[];
};

const DEFAULT_TIMEOUT = 5000;

export class TimeoutError extends Error {}

/** thrown by `this.skip()`: the case is marked pending, and the run carries on */
export class SkipError extends Error {}

function node(kind: Node["kind"], title: string, fn?: Fn): Node {
  return { kind, title, fn, children: [], before: [], after: [], beforeEach: [], afterEach: [] };
}

/** Runs one function with a deadline. The timer is armed *after* the case has started, so a case
 *  that calls `this.timeout(…)` on its first line really gets that long — the way mocha behaves.
 *  A hung case fails with the number, not with silence. */
async function withTimeout(fn: Fn, context: TestContext, limitOf: () => number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const running = Promise.resolve(fn.call(context));
  const ms = limitOf();
  try {
    await Promise.race([
      running,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new TimeoutError(`Timeout of ${ms}ms exceeded`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export type Runner = ReturnType<typeof createRunner>;

export function createRunner() {
  const root = node("root", "");
  const stack: Node[] = [root];
  const here = () => stack[stack.length - 1]!;

  function describe(title: string, fn: () => void) {
    const suite = node("suite", title);
    here().children.push(suite);
    stack.push(suite);
    try {
      fn();
    } finally {
      stack.pop();
    }
  }

  function it(title: string, fn?: Fn) {
    const test = node("test", title, fn);
    if (!fn) test.pending = true;
    here().children.push(test);
  }
  it.skip = (title: string) => it(title);

  const before = (fn: Fn) => here().before.push(fn);
  const after = (fn: Fn) => here().after.push(fn);
  const beforeEach = (fn: Fn) => here().beforeEach.push(fn);
  const afterEach = (fn: Fn) => here().afterEach.push(fn);

  /** depth-first, declaration order; every ancestor's `beforeEach` runs before each case, outermost
   *  first, and its `afterEach` after — the order mocha uses */
  async function run(
    from: Node = root,
    onResult?: (result: Result) => void,
    trail: string[] = [],
    ancestors: Node[] = [],
  ): Promise<Result[]> {
    const path = from.kind === "root" ? trail : [...trail, from.title];
    const results: Result[] = [];

    if (from.kind === "test") {
      const started = performance.now();
      let state: Result["state"] = from.pending ? "pending" : "passed";
      let message: string | undefined = from.pending ? "no body written yet" : undefined;
      const notes: string[] = [];
      let limit = DEFAULT_TIMEOUT;

      let skipped = false;
      const context: TestContext = {
        title: from.title,
        timeout: (ms: number) => {
          limit = Math.max(1, ms);
        },
        skip: () => {
          skipped = true;
          throw new SkipError("skipped while running");
        },
      };

      if (!from.pending) {
        const suites = ancestors.filter((item) => item.kind === "root" || item.kind === "suite");
        try {
          for (const suite of suites) {
            for (const hook of suite.beforeEach) await withTimeout(hook, context, () => DEFAULT_TIMEOUT);
          }
          if (from.fn) {
            await withTimeout(from.fn, context, () => limit);
            notes.push(`checked in ${Math.round(performance.now() - started)}ms`);
          }
          for (const suite of [...suites].reverse()) {
            for (const hook of suite.afterEach) await withTimeout(hook, context, () => DEFAULT_TIMEOUT);
          }
        } catch (error) {
          if (error instanceof SkipError) {
            state = "pending";
            message = error.message;
          } else {
            state = "failed";
            message = error instanceof Error ? error.message : String(error);
            if (error instanceof TimeoutError) notes.push("still running when the clock ran out");
          }
        }
        if (skipped && state === "passed") state = "pending";
      }

      const result: Result = {
        full: path.join(" › "),
        title: from.title,
        depth: path.length - 1,
        state,
        ms: Math.round((performance.now() - started) * 10) / 10,
        message,
        notes: notes.length ? notes : undefined,
      };
      results.push(result);
      onResult?.(result);
      return results;
    }

    const context: TestContext = {
      title: from.title,
      timeout: () => undefined,
      skip: () => {
        throw new SkipError("skipped while running");
      },
    };
    for (const hook of from.before) await withTimeout(hook, context, () => DEFAULT_TIMEOUT).catch(() => undefined);
    for (const child of from.children) {
      results.push(...(await run(child, onResult, path, [...ancestors, from])));
    }
    for (const hook of from.after) await withTimeout(hook, context, () => DEFAULT_TIMEOUT).catch(() => undefined);
    return results;
  }

  return { root, describe, it, before, after, beforeEach, afterEach, run };
}
