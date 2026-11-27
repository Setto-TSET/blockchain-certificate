import { supabase } from '../lib/supabase'

/** 0009 touch_last_seen: marks the caller as online. Best effort: a failed beat must never disturb the page. */
export async function touchLastSeen(): Promise<void> {
  try {
    await supabase.rpc('touch_last_seen')
  } catch {
    // offline or signed out between beats
  }
}
