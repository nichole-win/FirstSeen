/**
 * "Get started" (goal G-22.1): the four steps a newcomer needs, each ticked from what the site
 * really holds, so the app itself always says what to do next.
 *
 * Pure code: the caller passes in what it knows (the case list, which products have alerts on,
 * and whether this browser has already opened the sample). Nothing here reads storage or the clock.
 *
 * The steps, in order:
 *  1. sample: see what FirstSeen does on made-up data (nothing is stored).
 *  2. data:   put something real on the list (the one-click demo, or your own product).
 *  3. alerts: let FirstSeen open the Jira issue by itself.
 *  4. live:   write one comment and watch the issue appear. To make that work on any site we
 *             suggest a CVE that is already "affected and attacked, nobody wrote about it":
 *             naming it is the missing third fact, so its 24 hours start and the issue opens.
 */
import type { ClockPart } from './clocks';

export type StepId = 'sample' | 'data' | 'alerts' | 'live';

/** The few facts of a listed case this needs (a subset of the case list's rows). */
export interface StartCase {
  productKey: string;
  cveId: string;
  /** What the arguable clock still needs. */
  missing?: ClockPart[];
  startedAt?: string;
  archived?: boolean;
  /** The Jira issue FirstSeen opened for this case. */
  alertIssue?: string;
}

export interface StartInput {
  sawSample: boolean;
  /** Products with their Jira projects, in the order the site lists them. */
  products: { key: string; name: string; jiraProjectKeys: string[] }[];
  cases: StartCase[];
  /** Keys of the products whose alerts are on, with the project new issues go to. */
  alerts: { productKey: string; projectKey: string }[];
}

/** The comment to write for step 4: which CVE to name, and where. */
export interface LiveTry {
  cveId: string;
  productName: string;
  projectKey: string;
  /** Ready to paste. Names the CVE and nothing else the rules look for. */
  comment: string;
}

export interface StartStep {
  id: StepId;
  done: boolean;
}

export interface StartPlan {
  steps: StartStep[];
  /** The first step not done yet; undefined when all four are done. */
  next?: StepId;
  /** How many are done, for "2 of 4". */
  doneCount: number;
  /** Set when step 4 can be tried right now. */
  live?: LiveTry;
  /** An issue FirstSeen already opened, to point at when step 4 is done. */
  opened?: string;
}

/** A case where naming the CVE is the only fact missing, and nobody has said "we know" yet. */
const silent = (c: StartCase) =>
  !c.archived && !c.startedAt && !c.alertIssue && c.missing?.length === 1 && c.missing[0] === 'internalMention';

export function startPlan(input: StartInput): StartPlan {
  const hasData = input.products.length > 0;
  const opened = input.cases.find((c) => c.alertIssue)?.alertIssue;

  // Step 4 needs alerts on for the product of the suggested case: prefer such a product.
  let live: LiveTry | undefined;
  for (const a of input.alerts) {
    const product = input.products.find((p) => p.key === a.productKey);
    const c = input.cases.find((x) => x.productKey === a.productKey && silent(x));
    if (product && c) {
      live = {
        cveId: c.cveId,
        productName: product.name,
        projectKey: a.projectKey,
        comment: `Does ${c.cveId} affect ${product.name}? Please check.`,
      };
      break;
    }
  }

  const steps: StartStep[] = [
    // Someone who already has real data has seen enough of the sample.
    { id: 'sample', done: input.sawSample || hasData },
    { id: 'data', done: hasData },
    { id: 'alerts', done: input.alerts.length > 0 },
    { id: 'live', done: !!opened },
  ];
  const next = steps.find((s) => !s.done)?.id;
  return {
    steps,
    next,
    doneCount: steps.filter((s) => s.done).length,
    ...(live ? { live } : {}),
    ...(opened ? { opened } : {}),
  };
}
