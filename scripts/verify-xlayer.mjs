/**
 * Verify the three X Layer contracts on Sourcify — keyless, no API account.
 *
 * Prereq: forge build (deploy-l2.mjs already ran and patched the addresses
 * into src/config/chains.ts and src/lib/soulbound.ts).
 *
 *   node scripts/verify-xlayer.mjs
 */
import { readFileSync } from "node:fs";

const CHAIN_ID = 196;
const API = "https://sourcify.dev/server/v2";
const TARGETS = [
  { name: "NikBase", file: "src/config/chains.ts", anchor: "export const NIKBASE_CONTRACTS" },
  { name: "Game2048", file: "src/config/chains.ts", anchor: "export const GAME2048_CONTRACTS" },
  { name: "SoulboundStreak", file: "src/lib/soulbound.ts", anchor: "export const SOULBOUND_ADDR" },
];

function deployedAddress(file, anchor) {
  const src = readFileSync(file, "utf8");
  const start = src.indexOf(anchor);
  if (start === -1) throw new Error(`anchor not found in ${file}`);
  const body = src.slice(start, src.indexOf("};", start));
  const m = body.match(new RegExp(`\\b${CHAIN_ID}\\s*:\\s*"(0x[0-9a-fA-F]{40})"`));
  return m ? m[1] : undefined;
}

function stdInputFor(name) {
  const artifact = JSON.parse(readFileSync(`out/${name}.sol/${name}.json`, "utf8"));
  const meta = typeof artifact.metadata === "string" ? JSON.parse(artifact.metadata) : artifact.metadata;
  const sources = {};
  for (const p of Object.keys(meta.sources)) sources[p] = { content: readFileSync(p, "utf8") };
  const input = {
    language: "Solidity",
    sources,
    settings: {
      remappings: meta.settings.remappings,
      optimizer: meta.settings.optimizer,
      metadata: meta.settings.metadata,
      evmVersion: meta.settings.evmVersion,
      libraries: {},
      outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } },
    },
  };
  const target = Object.keys(meta.settings.compilationTarget)[0];
  const identifier = `${target}:${name}`;
  return { input, compilerVersion: meta.compiler.version, identifier };
}

let ok = 0;
for (const t of TARGETS) {
  const address = deployedAddress(t.file, t.anchor);
  if (!address) {
    console.log(`- ${t.name}: no X Layer address in config — deploy first`);
    continue;
  }
  console.log(`-- ${t.name} ${address}`);
  try {
    const { input, compilerVersion, identifier } = stdInputFor(t.name);
    const res = await fetch(`${API}/verify/${CHAIN_ID}/${address}`, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "dgdreams-xlayer-verify" },
      body: JSON.stringify({ stdJsonInput: input, compilerVersion, contractIdentifier: identifier }),
      signal: AbortSignal.timeout(180000),
    });
    const body = await res.json();
    if (res.status === 409 || body.match || body.creationMatch || body.customCode === "already_verified") {
      ok++;
      console.log("   v already verified on Sourcify");
      continue;
    }
    const vid = body.verificationId;
    if (!vid) {
      console.log(`   x ${res.status} ${JSON.stringify(body).slice(0, 200)}`);
      continue;
    }
    let outcome;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const s = await fetch(`${API}/verify/${vid}`, { signal: AbortSignal.timeout(30000) });
      const sj = await s.json();
      if (sj.isJobCompleted) { outcome = sj; break; }
    }
    const c = await fetch(`${API}/contract/${CHAIN_ID}/${address}`, { signal: AbortSignal.timeout(30000) });
    const cj = await c.json();
    if (outcome?.error || (!cj.creationMatch && !cj.runtimeMatch)) {
      console.log(`   x ${JSON.stringify(outcome?.error || cj).slice(0, 200)}`);
      continue;
    }
    ok++;
    console.log(`   v verified (${cj.creationMatch}/${cj.runtimeMatch})`);
  } catch (e) {
    console.log(`   x ${String(e).split("\n")[0].slice(0, 160)}`);
  }
}
console.log(`\nSourcify verified ${ok}/${TARGETS.length} X Layer contracts`);
