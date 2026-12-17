
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing Supabase environment variables. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY."
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Converts a Coach64 username into the email-shaped identifier
 * used by Supabase Auth.
 *
 * Example: "KnightPlayer" -> "knightplayer@coach64.local"
 */
export function usernameToEmail(username: string): string {
  const normalized = username.trim().toLowerCase();

  if (!/^[a-z0-9_]{3,24}$/.test(normalized)) {
    throw new Error(
      "Username must be 3–24 characters and contain only letters, numbers, and underscores."
    );
  }

  return `${normalized}@coach64.local`;
}
