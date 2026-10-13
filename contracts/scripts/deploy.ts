import { ethers, network } from "hardhat";

// Owner = system wallet (D-019). The deployer only pays for the deployment.
async function main() {
  const pk = process.env.SYSTEM_WALLET_PRIVATE_KEY;
  let owner: string;
  if (pk) {
    owner = new ethers.Wallet(pk).address;
  } else if (network.name === "hardhat") {
    owner = (await ethers.getSigners())[1]!.address; // local dry run only
  } else {
    throw new Error("SYSTEM_WALLET_PRIVATE_KEY is required to deploy to " + network.name);
  }
  const Registry = await ethers.getContractFactory("CertificateRegistry");
  const reg = await Registry.deploy(owner);
  await reg.waitForDeployment();
  const address = await reg.getAddress();
  console.log(`network: ${network.name}`);
  console.log(`CertificateRegistry: ${address}`);
  console.log(`owner (system wallet): ${owner}`);
  console.log("next: set CONTRACT_ADDRESS and VITE_CONTRACT_ADDRESS in .env, then:");
  console.log(`  pnpm -C contracts exec hardhat verify --network ${network.name} ${address} ${owner}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
