import crypto from "node:crypto";

// Minimal Cloudflare R2 client (S3 API, AWS Signature V4) for assets:push / assets:pull.
// Keys live in .env, never in code:
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
// The bucket is private: nothing here makes objects public.

export function r2Env() {
  const env = {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: process.env.R2_BUCKET,
  };
  const missing = Object.entries({ R2_ACCOUNT_ID: env.accountId, R2_ACCESS_KEY_ID: env.accessKeyId, R2_SECRET_ACCESS_KEY: env.secretAccessKey, R2_BUCKET: env.bucket })
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) throw new Error(`Falta no .env: ${missing.join(", ")} (ver README, "Ficheiros no R2")`);
  return env as { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };
}

const hmac = (key: crypto.BinaryLike, data: string) => crypto.createHmac("sha256", key).update(data).digest();
const sha256hex = (data: string) => crypto.createHash("sha256").update(data).digest("hex");
// RFC 3986 encoding of each path segment (S3 canonical URI).
const encodeKey = (key: string) =>
  key
    .split("/")
    .map((s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()))
    .join("/");

async function r2Fetch(method: "GET" | "PUT" | "HEAD", key: string, body?: Buffer, extraHeaders: Record<string, string> = {}) {
  const { accountId, accessKeyId, secretAccessKey, bucket } = r2Env();
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const uri = `/${bucket}/${encodeKey(key)}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = amzDate.slice(0, 8);
  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": "UNSIGNED-PAYLOAD",
    "x-amz-date": amzDate,
    ...Object.fromEntries(Object.entries(extraHeaders).map(([k, v]) => [k.toLowerCase(), v])),
  };
  const names = Object.keys(headers).sort();
  const canonical = [method, uri, "", ...names.map((n) => `${n}:${(headers[n] ?? "").trim()}`), "", names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
  const scope = `${day}/auto/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256hex(canonical)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, day), "auto"), "s3"), "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(toSign).digest("hex");
  const { host: _h, ...send } = headers;
  return fetch(`https://${host}${uri}`, {
    method,
    headers: { ...send, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}` },
    body: body ? new Uint8Array(body) : undefined,
  });
}

const fail = async (what: string, res: Response) => {
  const text = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
  return new Error(`R2 ${what}: ${res.status} ${text}`);
};

/** sha256 stored on the object, or null when it does not exist. */
export async function r2Head(key: string): Promise<string | null> {
  const res = await r2Fetch("HEAD", key);
  if (res.status === 404) return null;
  if (!res.ok) throw await fail(`HEAD ${key}`, res);
  return res.headers.get("x-amz-meta-sha256") ?? "";
}

export async function r2Put(key: string, body: Buffer, sha256: string, contentType: string) {
  const res = await r2Fetch("PUT", key, body, { "content-type": contentType, "x-amz-meta-sha256": sha256 });
  if (!res.ok) throw await fail(`PUT ${key}`, res);
}

export async function r2Get(key: string): Promise<Buffer> {
  const res = await r2Fetch("GET", key);
  if (!res.ok) throw await fail(`GET ${key}`, res);
  return Buffer.from(await res.arrayBuffer());
}
