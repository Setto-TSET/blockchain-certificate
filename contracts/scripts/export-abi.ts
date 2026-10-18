import { artifacts } from "hardhat";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Keeps the API's copy of the ABI in sync with the compiled contract. Rerun after any contract change.
async function main() {
  const { abi } = await artifacts.readArtifact("CertificateRegistry");
  const out = resolve(__dirname, "../../apps/api/src/lib/CertificateRegistry.abi.json");
  writeFileSync(out, JSON.stringify(abi, null, 2) + "\n");
  console.log(`ABI written to ${out}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
