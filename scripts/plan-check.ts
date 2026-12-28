import path from "node:path";
import { ROOT } from "./lib/post.ts";
import { approvedWarning, loadPlan, PLANS_DIR } from "./lib/plan.ts";
import { checkPlan, planTable, printIssues } from "./lib/plan-rules.ts";

// npm run plan:check -- <start-date | content/plans/<file>.yaml>
const arg = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!arg) {
  console.error("Uso: npm run plan:check -- <data-de-início>");
  process.exit(1);
}
const file = arg.endsWith(".yaml") ? path.resolve(ROOT, arg) : path.join(PLANS_DIR, `${arg}.yaml`);
const plan = loadPlan(file);

console.log(`${path.relative(ROOT, file)} · ${plan.start} · ${plan.days} dia(s)\n`);
console.log(planTable(plan.items));
console.log("");
const errors = printIssues(checkPlan(plan, file));
const w = approvedWarning();
if (w) console.log(`\n${w}`);
process.exit(errors ? 1 : 0);
