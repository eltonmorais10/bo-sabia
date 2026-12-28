import { hasFlag, loadPost, slugArg } from "./lib/post.ts";
import { checkPost } from "./lib/rules.ts";
import { actualSeconds, estimateSeconds, formatOf } from "./lib/duration.ts";
import { isStructured } from "./lib/schema.ts";

const slug = slugArg();
const post = loadPost(slug);
const issues = checkPost(post, { publish: hasFlag("publish") });
if (isStructured(post)) {
  const real = actualSeconds(post);
  console.log(
    `formato ${formatOf(post)} · estimado ${estimateSeconds(post).toFixed(1)} s` + (real !== null ? ` · real ${real.toFixed(1)} s` : ""),
  );
}
const errors = issues.filter((i) => i.level === "error");

for (const i of issues) console.log(`${i.level === "error" ? "✗" : "!"} ${i.msg}`);
console.log(
  errors.length
    ? `\n${slug}: ${errors.length} erro(s), ${issues.length - errors.length} aviso(s)`
    : `\n${slug}: OK${issues.length ? ` com ${issues.length} aviso(s)` : ""}`,
);
process.exit(errors.length ? 1 : 0);
