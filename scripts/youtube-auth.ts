import "dotenv/config";
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";
import { writeEnv, YT_SCOPES, youtubeEnv } from "./lib/youtube.ts";

// One-time authorization of the Bô Sabia? CV YouTube channel (and again if the token expires).
//   npm run youtube:auth
// Opens the browser at Google's consent page; Elton signs in with the account that owns the channel
// and picks the channel. The refresh token goes straight into .env (YOUTUBE_REFRESH_TOKEN) and is
// never printed. Needs YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in .env (OAuth client "Desktop app").

let env;
try {
  env = youtubeEnv();
} catch (e) {
  console.error(`✗ ${(e as Error).message}`);
  process.exit(1);
}
const { clientId, clientSecret } = env;
const verifier = crypto.randomBytes(48).toString("base64url");
const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
const state = crypto.randomBytes(16).toString("hex");

const server = http.createServer();
server.listen(0, "127.0.0.1", () => {
  const port = (server.address() as { port: number }).port;
  const redirect = `http://127.0.0.1:${port}`;
  const url =
    "https://accounts.google.com/o/oauth2/v2/auth?" +
    new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirect,
      response_type: "code",
      scope: YT_SCOPES.join(" "),
      access_type: "offline",
      prompt: "consent",
      code_challenge: challenge,
      code_challenge_method: "S256",
      state,
    });
  console.log("→ A abrir o browser para autorizares o canal do YouTube.");
  console.log(`  Se não abrir, copia este endereço para o browser:\n  ${url}\n`);
  execFile("open", [url], () => {});

  server.on("request", async (req, res) => {
    const q = new URL(req.url ?? "/", redirect).searchParams;
    if (!q.get("code") && !q.get("error")) {
      res.writeHead(404).end();
      return;
    }
    const done = (msg: string, ok: boolean) => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(`<p style="font:16px sans-serif">${msg}</p>`);
      server.close();
      if (!ok) process.exitCode = 1;
    };
    if (q.get("state") !== state) return done("Pedido inválido (state). Corre outra vez npm run youtube:auth.", false);
    if (q.get("error")) {
      console.error(`✗ autorização recusada: ${q.get("error")}`);
      return done("Autorização recusada. Podes fechar esta janela.", false);
    }
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: q.get("code")!,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirect,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
    });
    const data = (await r.json()) as { refresh_token?: string; access_token?: string; error?: string; error_description?: string };
    if (!r.ok || !data.refresh_token) {
      console.error(`✗ Google ${r.status}: ${data.error ?? "sem refresh_token"} ${data.error_description ?? ""}`);
      return done("Não foi possível obter o token. Vê o terminal.", false);
    }
    writeEnv("YOUTUBE_REFRESH_TOKEN", data.refresh_token);
    // Show which channel was authorized, so a wrong account is caught now.
    const ch = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
      headers: { Authorization: `Bearer ${data.access_token}` },
    }).then((x) => x.json() as Promise<{ items?: { id: string; snippet: { title: string; customUrl?: string } }[] }>);
    const c = ch.items?.[0];
    console.log(`✓ YOUTUBE_REFRESH_TOKEN gravado no .env${c ? ` · canal: ${c.snippet.title} ${c.snippet.customUrl ?? ""} (${c.id})` : " · ! nenhum canal nesta conta"}`);
    done("Pronto! O canal ficou autorizado. Podes fechar esta janela.", true);
  });
});
