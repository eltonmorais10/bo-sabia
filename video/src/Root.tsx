import { Composition, staticFile, type CalculateMetadataFunction } from "remotion";
import type { Alignment, Post } from "../../scripts/lib/schema";
import { Cover, type CoverProps } from "./Cover";
import { Reel, type ReelProps } from "./Reel";
import { Slide, type Carousel, type SlideProps } from "./Slide";
import { scaleAlignment, tailSeconds } from "./timing";

export const FPS = 30;
const calculateMetadata: CalculateMetadataFunction<ReelProps> = async ({ props }) => {
  const load = async <T,>(file: string): Promise<T> => {
    const res = await fetch(staticFile(`posts/${props.slug}/${file}`));
    if (!res.ok) throw new Error(`${props.slug}/${file}: ${res.status}. Correste npm run narrate?`);
    return res.json() as Promise<T>;
  };
  const post = await load<Post>("post.json");
  const alignment = scaleAlignment(await load<Alignment>("assets/alignment.json"), post.narration?.tempo ?? 1);
  return {
    durationInFrames: Math.ceil((alignment.duration + tailSeconds(post)) * FPS),
    props: { ...props, post, alignment },
  };
};

const coverMetadata: CalculateMetadataFunction<CoverProps> = async ({ props }) => {
  const res = await fetch(staticFile(`posts/${props.slug}/post.json`));
  if (!res.ok) throw new Error(`${props.slug}/post.json: ${res.status}`);
  const post = (await res.json()) as Post;
  // A repurpose (e.g. publishAs: image) can bring its own cover and drop the reel's theme, without touching post.json.
  const o = props.override;
  return { props: { ...props, post: o ? { ...post, cover: o.cover ?? post.cover, theme: o.theme === null ? undefined : o.theme ?? post.theme } : post } };
};

// Carousel: one frame per slide, rendered as an image sequence by scripts/carousel.ts.
const slideMetadata: CalculateMetadataFunction<SlideProps> = async ({ props }) => {
  const get = async <T,>(file: string) => {
    const res = await fetch(staticFile(`posts/${props.slug}/${file}`));
    if (!res.ok) throw new Error(`${props.slug}/${file}: ${res.status}`);
    return (await res.json()) as T;
  };
  const carousel = await get<Carousel>("carousel.json");
  const post = await get<Post>("post.json");
  // A carousel that repurposes a reel can carry its own theme (e.g. diaspora week) without touching the reel's post.json.
  return { durationInFrames: carousel.slides.length, props: { ...props, post: carousel.theme ? { ...post, theme: carousel.theme } : post, carousel } };
};

// Reels and covers are 1080x1920 (9:16); render.ts checks the files with ffprobe.
export const RemotionRoot = () => (
  <>
  <Composition
    id="Reel"
    component={Reel}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={FPS * 60}
    defaultProps={{ slug: "darwin-santiago-1832" } as ReelProps}
    calculateMetadata={calculateMetadata}
  />
  <Composition
    id="Cover"
    component={Cover}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={1}
    defaultProps={{ slug: "aeroporto-sal-1939" } as CoverProps}
    calculateMetadata={coverMetadata}
  />
  <Composition
    id="Slide"
    component={Slide}
    width={1080}
    height={1350}
    fps={1}
    durationInFrames={6}
    defaultProps={{ slug: "aeroporto-sal-1939" } as SlideProps}
    calculateMetadata={slideMetadata}
  />
  </>
);
