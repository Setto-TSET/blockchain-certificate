import { Wallet } from "ethers";

// Prints fresh keys once. Copy them into the root .env and a password manager; never commit them.
for (const name of ["DEPLOYER", "SYSTEM_WALLET"]) {
  const w = Wallet.createRandom();
  console.log(`# ${name} address: ${w.address}`);
  console.log(`${name}_PRIVATE_KEY=${w.privateKey}`);
}
