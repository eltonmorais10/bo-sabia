import { allPlanItems, appendIdea, approvedWarning, loadPlan, savePlan, setIdeaStatus, today, type PlanItem } from "./lib/plan.ts";
import { checkPlan, planTable, printIssues } from "./lib/plan-rules.ts";

// Deterministic plan edits (the research parts of /plan are done by Claude):
//   npm run plan:set -- approve <id> [<id>...]
//   npm run plan:set -- reject <id> "<motivo>"
//   npm run plan:set -- move <id> <YYYY-MM-DD>
//   npm run plan:set -- produced <id> <slug>
//   npm run plan:set -- published <id|slug>   (plano + ideas.yaml)
//   npm run plan:set -- idea "<texto>" [--from="comentário no Instagram"] [--island=Sal] [--category=aviação]
//   npm run plan:set -- next            (próximo item aprovado com production: auto, em JSON)

const [cmd, ...rest] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const flag = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const die = (msg: string): never => {
  console.error(`✗ ${msg}`);
  process.exit(1);
};

function edit(id: string, change: (item: PlanItem) => void) {
  const hit = allPlanItems().find(({ item }) => item.id === id);
  if (!hit) die(`não existe nenhum item com id ${id}`);
  const plan = loadPlan(hit!.file);
  const item = plan.items.find((i) => i.id === id)!;
  change(item);
  savePlan(hit!.file, plan);
  return { file: hit!.file, plan, item };
}

switch (cmd) {
  case "approve": {
    if (!rest.length) die("indica pelo menos um id");
    for (const id of rest) {
      const { item } = edit(id, (i) => {
        if (i.status !== "proposed") die(`${id} está em ${i.status}; só se aprovam itens proposed`);
        i.status = "topic_approved";
      });
      console.log(`✓ ${item.id} (${item.date}) aprovado: ${item.title}`);
    }
    break;
  }
  case "reject": {
    const [id, ...reason] = rest;
    if (!id || !reason.length) die('uso: reject <id> "<motivo>"');
    const { item } = edit(id!, (i) => {
      i.status = "rejected";
      i.rejectedReason = reason.join(" ");
    });
    console.log(`✓ ${item.id} rejeitado: ${item.rejectedReason}`);
    console.log(`→ falta um substituto para ${item.date} (com replaces: ${item.id}) que tenha em conta o motivo.`);
    break;
  }
  case "move": {
    const [id, date] = rest;
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) die("uso: move <id> <YYYY-MM-DD>");
    const { file, plan, item } = edit(id!, (i) => {
      i.date = date!;
    });
    console.log(`✓ ${item.id} passa para ${item.date}\n`);
    console.log(planTable(plan.items));
    printIssues(checkPlan(plan, file));
    break;
  }
  case "produced": {
    const [id, slug] = rest;
    if (!id || !slug) die("uso: produced <id> <slug>");
    const { item } = edit(id!, (i) => {
      i.status = "produced";
      i.slug = slug;
    });
    console.log(`✓ ${item.id} produzido como ${slug}`);
    break;
  }
  case "published": {
    // By plan id or by slug: marks the plan item (if any) and the post in ideas.yaml as published.
    const [key] = rest;
    if (!key) die("uso: published <id|slug>");
    const hit = allPlanItems().find(({ item }) => item.id === key || item.slug === key);
    const slug = hit?.item.slug ?? (hit ? undefined : key);
    if (hit) {
      edit(hit.item.id, (i) => {
        i.status = "published";
      });
      console.log(`✓ ${hit.item.id} publicado`);
    }
    if (slug && setIdeaStatus(slug, "published")) console.log(`✓ ${slug} marcado como publicado em content/ideas.yaml`);
    else if (!hit) die(`não encontrei ${key} no plano nem em content/ideas.yaml`);
    break;
  }
  case "idea": {
    const text = rest.join(" ").trim();
    if (!text) die('uso: idea "<texto>"');
    appendIdea({
      title: text,
      status: "idea",
      addedAt: today(),
      ...(flag("from") && { from: flag("from") }),
      ...(flag("island") && { island: flag("island") }),
      ...(flag("category") && { category: flag("category") }),
    });
    console.log(`✓ ideia guardada em content/ideas.yaml: ${text}`);
    break;
  }
  case "next": {
    const next = allPlanItems()
      .filter(({ item }) => item.status === "topic_approved" && item.production === "auto")
      .sort((a, b) => a.item.date.localeCompare(b.item.date))[0];
    if (!next) die("não há itens aprovados com production: auto");
    console.log(JSON.stringify(next!.item, null, 2));
    break;
  }
  default:
    die("comandos: approve, reject, move, produced, published, idea, next");
}

const w = approvedWarning();
if (w) console.log(`\n${w}`);
