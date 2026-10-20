import { ethers } from "hardhat";

// Thesis chapter 4: gas for N single issueCertificate calls vs one issueBatch of N. Runs on the in-process Hardhat network.
const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const SIZES = [1, 10, 25, 50];

async function main(): Promise<void> {
  const [, systemWallet, issuer] = await ethers.getSigners();
  const registry = await ethers.deployContract("CertificateRegistry", [systemWallet!.address]);
  const owner = registry.connect(systemWallet!);
  await (await owner.approveIssuer(issuer!.address)).wait();

  let seq = 0;
  const row = () => {
    seq += 1;
    return { uid: ethers.id(`cert-${seq}`), hash: ethers.id(`file-${seq}`), student: ethers.id(`student-${seq}`) };
  };

  console.log("| N | issueCertificate × N (gas) | issueBatch(N) (gas) | saved |");
  console.log("|---:|---:|---:|---:|");
  for (const n of SIZES) {
    let single = 0n;
    for (let i = 0; i < n; i++) {
      const r = row();
      const receipt = await (await owner.issueCertificate(r.uid, r.hash, CID, issuer!.address, r.student)).wait();
      single += receipt!.gasUsed;
    }
    const rows = Array.from({ length: n }, row);
    const receipt = await (
      await owner.issueBatch(
        rows.map((r) => r.uid),
        rows.map((r) => r.hash),
        rows.map(() => CID),
        issuer!.address,
        rows.map((r) => r.student),
      )
    ).wait();
    const batched = receipt!.gasUsed;
    const saved = Number(((single - batched) * 10000n) / single) / 100;
    console.log(`| ${n} | ${single} | ${batched} | ${saved.toFixed(2)}% |`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
