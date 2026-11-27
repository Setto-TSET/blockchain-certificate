-- Self-healing nonce: reserve max(stored next_nonce, the chain's pending nonce). If another database (local dev, an older
-- deploy) sent from the same system wallet, the counter catches up instead of failing with "nonce too low".
create or replace function public.reserve_nonce_at_least(p_min bigint) returns bigint
language sql security definer set search_path = '' as $$
  update public.system_wallet_state set next_nonce = greatest(next_nonce, p_min) + 1 where id = 1
  returning next_nonce - 1;
$$;
revoke all on function public.reserve_nonce_at_least(bigint) from public, anon, authenticated;
