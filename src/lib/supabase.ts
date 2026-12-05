import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const isTestSupabase =
  supabaseUrl === "https://blmlrzhedmuxthtqrylg.supabase.co" ||
  supabaseUrl === "https://blmlrzhedmuxthtqrylg.supabase.co/";

const requiresTestSupabase =
  process.env.NEXT_PUBLIC_REQUIRE_TEST_SUPABASE === "true";

export const supabase =
  requiresTestSupabase && !isTestSupabase
    ? null
    : createClient(supabaseUrl, supabaseAnonKey);
