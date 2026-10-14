const SECRET_ENVS = ["SEPOLIA_RPC_URL", "SYSTEM_WALLET_PRIVATE_KEY", "PINATA_JWT", "SUPABASE_SERVICE_ROLE_KEY", "WALLET_ENC_KEY"];

/** Remove things that must never reach the database or logs. Tx hashes (0x+64 hex) are public and kept. */
export function scrub(message: string): string {
  let out = message;
  for (const name of SECRET_ENVS) {
    const v = process.env[name]?.trim();
    if (!v) continue;
    out = out.split(v).join("[secret]");
    if (/^0x/i.test(v)) out = out.split(v.slice(2)).join("[secret]");
  }
  return out
    .replace(/https?:\/\/[^\s"']+/g, "[url]")
    .replace(/\/v[23]\/[A-Za-z0-9_-]{16,}/g, "/[key]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[jwt]")
    .replace(/sb_secret_[\w-]+/g, "[secret]")
    .slice(0, 500);
}
