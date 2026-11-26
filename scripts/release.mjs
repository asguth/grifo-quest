// Publica uma versão do Grifo Quest.
//
//   node scripts/release.mjs X.Y.Z[-pre] ["notas"]          padrão: o CI faz o build
//   node scripts/release.mjs X.Y.Z[-pre] --bump              só grava a versão nos manifestos
//   node scripts/release.mjs X.Y.Z ["notas"] --local [--build-only | --publish-only]   emergência
//
// Padrão (CI): confere que tauri.conf.json, package.json e os Cargo.toml estão na versão, que a
// árvore está limpa e que o HEAD já está no GitHub; monta as notas (as passadas ou o log desde a
// última tag) e cria a tag anotada `vX.Y.Z` com elas, depois envia a tag. O workflow
// `.github/workflows/release.yml` compila, assina (SignPath + updater) e cria a Release. Versão com
// sufixo (`0.7.0-beta.1`) sai como prerelease e não chega a quem usa a versão estável.
//
// --local: o caminho antigo, para emergência (CI fora do ar). Gera o instalador NSIS assinado para o
// updater nesta máquina (chave em ~/.tauri/grifo-quest.key e src-tauri/cloud.env, os dois fora do
// repo), monta o latest.json e cria a Release com o gh. Sem a assinatura da SignPath. Precisa de
// nenhum grifo-quest-mcp.exe rodando de target/release (o Claude conectado ao MCP trava o build).

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { latestJson } from "./latest-json.mjs";

const REPO = "asguth/grifo-quest";
const KEY = join(homedir(), ".tauri", "grifo-quest.key");
const MANIFESTS_JSON = ["src-tauri/tauri.conf.json", "package.json"];
const MANIFESTS_CARGO = ["src-tauri/Cargo.toml", "mcp-server/Cargo.toml"];

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const [version, givenNotes] = args.filter((a) => !a.startsWith("--"));

if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version ?? "")) {
  console.error('uso: node scripts/release.mjs X.Y.Z[-pre] ["notas"] [--bump | --local [--build-only | --publish-only]]');
  process.exit(1);
}
const tag = `v${version}`;
const prerelease = version.includes("-");

// pnpm no Windows é um .cmd e precisa do shell; git e gh são .exe e vão sem shell (texto com espaço).
const run = (cmd, cmdArgs, env = {}, shell = false) => execFileSync(cmd, cmdArgs, { stdio: "inherit", shell, env: { ...process.env, ...env } });
const out = (cmd, cmdArgs) => execFileSync(cmd, cmdArgs, { encoding: "utf8" }).trim();

const jsonVersion = (path) => JSON.parse(readFileSync(path, "utf8")).version;
const cargoVersion = (path) => readFileSync(path, "utf8").match(/^version = "(.*)"$/m)?.[1];

function setVersions() {
  for (const path of MANIFESTS_JSON) {
    const json = JSON.parse(readFileSync(path, "utf8"));
    json.version = version;
    writeFileSync(path, JSON.stringify(json, null, 2) + "\n");
  }
  for (const path of MANIFESTS_CARGO) {
    writeFileSync(path, readFileSync(path, "utf8").replace(/^version = ".*"$/m, `version = "${version}"`));
  }
}

function checkVersions() {
  const wrong = [
    ...MANIFESTS_JSON.map((p) => [p, jsonVersion(p)]),
    ...MANIFESTS_CARGO.map((p) => [p, cargoVersion(p)]),
  ].filter(([, v]) => v !== version);
  if (wrong.length) {
    for (const [p, v] of wrong) console.error(`${p} está em ${v}`);
    console.error(`rode \`node scripts/release.mjs ${version} --bump\`, confira o Cargo.lock e faça o commit antes da tag`);
    process.exit(1);
  }
}

/** Notas: as passadas na linha de comando ou os commits desde a última tag. */
function notes() {
  if (givenNotes) return givenNotes;
  let since = "";
  try {
    since = out("git", ["describe", "--tags", "--abbrev=0", "HEAD"]);
  } catch {
    // primeira tag do repositório
  }
  const log = out("git", ["log", "--no-merges", "--format=- %s", since ? `${since}..HEAD` : "HEAD"]);
  return `Grifo Quest ${version}\n\n${log}`;
}

function tagAndPush() {
  checkVersions();
  if (out("git", ["status", "--porcelain"])) {
    console.error("há mudanças sem commit: faça o commit antes de criar a tag");
    process.exit(1);
  }
  run("git", ["fetch", "origin", "--tags"]);
  const head = out("git", ["rev-parse", "HEAD"]);
  const remote = out("git", ["branch", "-r", "--contains", head]);
  if (!remote) {
    console.error("o HEAD ainda não está no GitHub: dê push no branch antes de criar a tag");
    process.exit(1);
  }
  if (out("git", ["tag", "-l", tag])) {
    console.error(`a tag ${tag} já existe`);
    process.exit(1);
  }
  const text = notes();
  console.log(`\n${text}\n`);
  run("git", ["tag", "-a", tag, "-m", text]);
  run("git", ["push", "origin", tag]);
  console.log(`Tag ${tag} enviada: o CI vai compilar, assinar e publicar${prerelease ? " (prerelease)" : ""}.`);
  console.log(`Acompanhe em https://github.com/${REPO}/actions`);
}

// ---------------------------------------------------------------------------------------------
// --local (emergência)
// ---------------------------------------------------------------------------------------------

const outDir = join("target", "release", "publish");
// Nome sem espaço: é o que vai na URL da Release.
const asset = `Grifo-Quest_${version}_x64-setup.exe`;

function buildLocal() {
  if (!existsSync(KEY)) {
    console.error(`chave de assinatura não encontrada em ${KEY}`);
    process.exit(1);
  }
  if (!existsSync(join("src-tauri", "cloud.env"))) {
    console.error("o build oficial precisa de src-tauri/cloud.env (veja cloud.env.example)");
    process.exit(1);
  }
  setVersions();
  run("pnpm", ["tauri", "build", "--bundles", "nsis"], { TAURI_SIGNING_PRIVATE_KEY: readFileSync(KEY, "utf8"), TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "" }, process.platform === "win32");
  const built = join("target", "release", "bundle", "nsis", `Grifo Quest_${version}_x64-setup.exe`);
  copyFileSync(built, join(outDir, asset));
  copyFileSync(`${built}.sig`, join(outDir, `${asset}.sig`));
}

function publishLocal() {
  const text = givenNotes ?? `Grifo Quest ${version}`;
  const manifest = join(outDir, "latest.json");
  const signature = readFileSync(join(outDir, `${asset}.sig`), "utf8");
  const url = `https://github.com/${REPO}/releases/download/${tag}/${asset}`;
  writeFileSync(manifest, JSON.stringify(latestJson({ version, signature, url, notes: text }), null, 2) + "\n");
  const channel = prerelease ? ["--prerelease", "--latest=false"] : ["--latest"];
  run("gh", ["release", "create", tag, join(outDir, asset), join(outDir, `${asset}.sig`), manifest, "--repo", REPO, "--title", `Grifo Quest ${version}`, "--notes", text, ...channel]);
  console.log(`Release ${tag} publicada (build local, sem SignPath).`);
}

if (flags.has("--bump")) {
  setVersions();
  console.log(`Versão ${version} gravada. Rode \`cargo check\` (atualiza o Cargo.lock) e faça o commit.`);
} else if (flags.has("--local")) {
  mkdirSync(outDir, { recursive: true });
  if (!flags.has("--publish-only")) buildLocal();
  if (!flags.has("--build-only")) publishLocal();
} else {
  tagAndPush();
}
