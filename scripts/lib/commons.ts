// Wikimedia Commons API helpers. Policy asks for a descriptive User-Agent.
const API = "https://commons.wikimedia.org/w/api.php";
export const USER_AGENT = "bo-sabia-cv/0.1 (personal history project; Node fetch)";

// Commons answers bursts with 429; wait and retry instead of failing the whole run.
export async function commonsFetch(url: string, tries = 5): Promise<Response> {
  for (let i = 0; ; i++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.status !== 429 || i >= tries - 1) return res;
    const wait = Math.max(Number(res.headers.get("retry-after")) || 0, 5 * 2 ** i);
    console.log(`  … Commons pediu para esperar (429), nova tentativa em ${wait}s`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}

export type CommonsInfo = {
  title: string;
  pageUrl: string;
  downloadUrl: string; // rendered thumbnail, max 3000 px wide
  mime: string;
  originalUrl: string;
  originalMime: string;
  bytes: number;
  width: number;
  height: number;
  author: string;
  license: string;
  licenseUrl?: string;
  date?: string;
  description?: string;
};

type ExtMeta = Record<string, { value: string } | undefined>;

export function stripHtml(html: string) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function api(params: Record<string, string>) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  const res = await commonsFetch(url);
  if (!res.ok) throw new Error(`Commons API ${res.status}: ${url}`);
  return res.json() as Promise<any>;
}

function toInfo(page: any): CommonsInfo | null {
  const ii = page?.imageinfo?.[0];
  if (!ii) return null;
  const m: ExtMeta = ii.extmetadata ?? {};
  const v = (k: string) => (m[k]?.value ? stripHtml(m[k]!.value) : undefined);
  return {
    title: page.title,
    pageUrl: ii.descriptionurl,
    // A rendered thumbnail is always JPEG/PNG (TIFFs and huge originals are converted).
    downloadUrl: ii.thumburl ?? ii.url,
    mime: ii.thumbmime ?? ii.mime,
    originalUrl: ii.url,
    originalMime: ii.mime,
    bytes: ii.size,
    width: ii.width,
    height: ii.height,
    author: v("Artist") ?? v("Credit") ?? "",
    license: v("LicenseShortName") ?? v("License") ?? "",
    licenseUrl: v("LicenseUrl"),
    date: v("DateTimeOriginal")?.replace(/\s*date QS:\S+/g, "").trim(),
    description: v("ImageDescription"),
  };
}

const IMAGEINFO = {
  prop: "imageinfo",
  iiprop: "url|mime|size|extmetadata",
  iiurlwidth: "3000",
  iiextmetadatafilter: "Artist|Credit|LicenseShortName|License|LicenseUrl|DateTimeOriginal|ImageDescription",
  iiextmetadatalanguage: "en",
};

export async function fileInfo(title: string): Promise<CommonsInfo> {
  const data = await api({ action: "query", titles: title, ...IMAGEINFO });
  const page = data.query?.pages?.[0];
  if (!page || page.missing) throw new Error(`Não existe no Commons: ${title}`);
  const info = toInfo(page);
  if (!info) throw new Error(`Sem imageinfo: ${title}`);
  return info;
}

// Files in a Commons category (not recursive), with the same metadata as search().
export async function categoryFiles(category: string, limit = 50): Promise<CommonsInfo[]> {
  const data = await api({
    action: "query",
    generator: "categorymembers",
    gcmtitle: category.startsWith("Category:") ? category : `Category:${category}`,
    gcmtype: "file",
    gcmlimit: String(limit),
    ...IMAGEINFO,
  });
  return ((data.query?.pages ?? []) as any[]).map(toInfo).filter((i): i is CommonsInfo => i !== null);
}

export async function search(query: string, limit = 20): Promise<CommonsInfo[]> {
  const data = await api({
    action: "query",
    generator: "search",
    gsrsearch: `filetype:bitmap ${query}`,
    gsrnamespace: "6",
    gsrlimit: String(limit),
    ...IMAGEINFO,
  });
  const pages: any[] = data.query?.pages ?? [];
  return pages
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map(toInfo)
    .filter((i): i is CommonsInfo => i !== null);
}

const FREE_LICENSE = /public domain|^pd\b|^pd-|cc0|^cc[ -]by(-sa)?\b/i;
const NON_FREE = /\bnc\b|\bnd\b|non-?commercial|no ?deriv|fair use/i;

export function isFreeLicense(license: string) {
  return FREE_LICENSE.test(license) && !NON_FREE.test(license);
}
