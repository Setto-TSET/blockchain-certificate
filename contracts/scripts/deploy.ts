import { ethers, network } from "hardhat";

// Deploys with DEPLOYER_PRIVATE_KEY, then hands ownership to the system wallet that signs every
// issue/revoke (custodial model, DECISIONS #3). Prints the values to copy into .env and system_config.
async function main() {
  const [deployer] = await ethers.getSigners();
  const systemKey = process.env.SYSTEM_WALLET_PRIVATE_KEY;
  const systemWallet = systemKey ? new ethers.Wallet(systemKey).address : deployer.address;

  const registry = await ethers.deployContract("CertificateRegistry");
  await registry.waitForDeployment();
  const address = await registry.getAddress();
  console.log(`CertificateRegistry deployed to ${address} on ${network.name} by ${deployer.address}`);

  if (systemWallet !== deployer.address) {
    await (await registry.transferOwnership(systemWallet)).wait();
    console.log(`Ownership transferred to system wallet ${systemWallet}`);
  } else {
    console.warn("SYSTEM_WALLET_PRIVATE_KEY not set: deployer stays owner");
  }

  console.log("\n# root .env");
  console.log(`CONTRACT_ADDRESS=${address}`);
  console.log(`VITE_CONTRACT_ADDRESS=${address}`);
  console.log("\n-- Supabase SQL editor");
  console.log(`update public.system_config set value = '"${address}"', updated_at = now() where key = 'contract_address';`);
  console.log(`\nVerify: npx hardhat verify --network ${network.name} ${address}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
