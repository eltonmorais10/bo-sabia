import { AbsoluteFill, staticFile } from "remotion";
import { segmentsOf, type Post } from "../../scripts/lib/schema";
import { DiasporaHeader, isDiaspora } from "./Diaspora";
import { HookText } from "./HookText";
import { KenBurns } from "./KenBurns";

export type CoverProps = {
  slug: string;
  post?: Post;
  // Repurpose: its own cover image/text, and theme null to drop the reel's theme (e.g. the diaspora week).
  override?: { cover?: Post["cover"]; theme?: Post["theme"] | null };
};

// Thumbnail: the hook image at full bleed with the hook sentence, as on the reel's first frame,
// unless post.cover picks another image or text.
export const Cover = ({ slug, post }: CoverProps) => {
  if (!post) return <AbsoluteFill style={{ backgroundColor: "black" }} />;
  const hook = segmentsOf(post)[0]!;
  const img = post.images.find((i) => i.id === (post.cover?.image ?? hook.image));
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      {img?.credit ? (
        <KenBurns src={staticFile(`posts/${slug}/assets/${img.credit.file}`)} focus={img.focus} index={0} />
      ) : null}
      <AbsoluteFill style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.25), transparent 30%, transparent 70%, rgba(0,0,0,0.4))" }} />
      <HookText text={post.cover?.text ?? hook.screenText ?? hook.text} en={post.cover?.en ?? (post.cover?.text ? undefined : hook.en)} at={post.cover?.textAt ?? hook.textAt} />
      {isDiaspora(post) ? <DiasporaHeader post={post} /> : null}
    </AbsoluteFill>
  );
};
