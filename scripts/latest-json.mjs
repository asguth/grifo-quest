// SPDX-License-Identifier: AGPL-3.0-only
//
// Monta o latest.json que o updater do Tauri consulta:
//   node scripts/latest-json.mjs <versão> <arquivo.sig> <url do instalador> [notas.md]
// A assinatura é a do instalador final (depois da SignPath), lida do .sig. Usado pelo workflow de
// release e pelo `release.mjs --local`.

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function latestJson({ version, signature, url, notes, date = new Date() }) {
  return {
    version,
    notes,
    pub_date: date.toISOString(),
    platforms: { "windows-x86_64": { signature: signature.trim(), url } },
  };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/").replace(/^(?!\/)/, "/")}`) {
  const [version, sigPath, url, notesPath] = process.argv.slice(2);
  if (!version || !sigPath || !url) {
    console.error("uso: node scripts/latest-json.mjs <versão> <arquivo.sig> <url> [notas.md]");
    process.exit(1);
  }
  const notes = notesPath ? readFileSync(notesPath, "utf8").trim() : `Grifo Quest ${version}`;
  const signature = readFileSync(sigPath, "utf8");
  if (!signature.trim()) {
    console.error(`assinatura vazia em ${sigPath}`);
    process.exit(1);
  }
  process.stdout.write(JSON.stringify(latestJson({ version, signature, url, notes }), null, 2) + "\n");
}
