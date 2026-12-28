import type { Post } from "./schema";

// Author shown in slide, caption and YouTube credits. Commons fills "Artist" with English
// placeholders when the author is not known ("unknown/unstated at the source",
// "Unknown author Unknown author", "Anonymous Unknown author"): those become "autor desconhecido".
// Pure (no node imports), because the Remotion slides import it too.
export function creditName(img: Post["images"][number]): string {
  const name = img.creditAs ?? img.credit?.author ?? "";
  return /^(unknown|anonymous)\b|unstated at the source/i.test(name.trim()) ? "autor desconhecido" : name;
}
