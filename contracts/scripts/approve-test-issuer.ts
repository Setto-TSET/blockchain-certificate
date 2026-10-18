import { ethers } from "hardhat";

// Manual-testing helper: run as the contract owner (system wallet).
// ISSUER=0x... CONTRACT_ADDRESS=0x... npx hardhat run scripts/approve-test-issuer.ts --network sepolia
async function main() {
  const { CONTRACT_ADDRESS, ISSUER } = process.env;
  if (!CONTRACT_ADDRESS || !ISSUER) throw new Error("set CONTRACT_ADDRESS and ISSUER");
  const registry = await ethers.getContractAt("CertificateRegistry", CONTRACT_ADDRESS);
  await (await registry.approveIssuer(ISSUER)).wait();
  console.log(`approved ${ISSUER}: ${await registry.approvedIssuers(ISSUER)}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
