import "server-only";
import type {
  DatabaseFindings,
  Finding,
} from "~/server/alerts/alert-findings.schema";
import { alertKinds } from "~/server/alerts/alert-kinds.schema";

const lineOf = (finding: Finding, before: number | undefined) => {
  const change =
    before === undefined || before === finding.count
      ? ""
      : ` (${finding.count > before ? "+" : ""}${finding.count - before} since the last message)`;
  const amounts =
    finding.amounts.length === 0
      ? ""
      : `, ${finding.amounts.join(" and ")} open`;
  const more = finding.count > finding.examples.length ? "First: " : "";
  return `- **${alertKinds[finding.kind].name}:** ${finding.count}${change}${amounts}. ${more}${finding.examples.join("; ")}.`;
};

const sectionOf = (
  now: DatabaseFindings,
  before: DatabaseFindings | undefined,
) => {
  const lines = now.found.map((finding) =>
    lineOf(
      finding,
      // A check that did not run last time has no earlier number.
      before === undefined ||
        before.problem !== null ||
        before.notChecked.includes(finding.kind)
        ? undefined
        : (before.found.find(({ kind }) => kind === finding.kind)?.count ?? 0),
    ),
  );
  const notChecked = now.notChecked.map((kind) => alertKinds[kind].name);
  return [
    `**${now.database}**`,
    ...lines,
    ...(now.problem === null
      ? []
      : [`- This check could not be finished. ${now.problem}`]),
    ...(now.problem === null && lines.length === 0
      ? ["- Nothing needs your attention."]
      : []),
    ...(notChecked.length === 0
      ? []
      : [
          `- Not checked, because your Odoo rights or the installed apps don't allow it: ${notChecked.join(", ")}.`,
        ]),
  ].join("\n");
};

/** The message, written by code from what Odoo returned; no AI takes part. */
export const alertText = (
  findings: DatabaseFindings[],
  before: DatabaseFindings[],
  day: string,
) =>
  [
    `Your Odoo check of ${day}:`,
    ...findings.map((now) =>
      sectionOf(
        now,
        before.find(({ database }) => database === now.database),
      ),
    ),
  ].join("\n\n");
