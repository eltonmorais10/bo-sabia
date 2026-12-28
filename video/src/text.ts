// Same as scripts/lib/post.ts, kept here so the video bundle does not import Node code.
export const stripAudioTags = (text: string) => text.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
