import { Wallet } from 'ethers';

// Prints two fresh keypairs ONCE. Copy them into the root .env (never commit),
// store a backup in a password manager, then clear the terminal.
for (const label of ['DEPLOYER', 'SYSTEM_WALLET']) {
  const w = Wallet.createRandom();
  console.log(`# ${label} address: ${w.address}`);
  console.log(`${label}_PRIVATE_KEY=${w.privateKey}`);
}
