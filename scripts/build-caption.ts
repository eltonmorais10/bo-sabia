import fs from "node:fs";
import path from "node:path";
import { loadPost, OUT_DIR, ROOT, slugArg } from "./lib/post.ts";
import { buildCaption, buildFacebook, INSTAGRAM_CAPTION_LIMIT } from "./lib/caption.ts";

const post = loadPost(slugArg());
const caption = buildCaption(post);

fs.mkdirSync(OUT_DIR, { recursive: true });
const file = path.join(OUT_DIR, `${post.slug}.caption.txt`);
fs.writeFileSync(file, caption);

console.log(caption);
console.log(`--- ${caption.length}/${INSTAGRAM_CAPTION_LIMIT} caracteres → ${path.relative(ROOT, file)}`);
if (!post.descriptions.kea.reviewed) console.log("! O crioulo ainda é rascunho: precisa da tua revisão.");

const facebook = buildFacebook(post);
if (facebook) {
  const fbFile = path.join(OUT_DIR, `${post.slug}.facebook.txt`);
  fs.writeFileSync(fbFile, facebook);
  console.log(`--- Facebook: ${facebook.length} caracteres → ${path.relative(ROOT, fbFile)}`);
  if (!post.facebook!.keaReviewed) console.log("! O crioulo do texto do Facebook ainda é rascunho.");
} else {
  console.log("! sem texto do Facebook (campo facebook no post.json)");
}
