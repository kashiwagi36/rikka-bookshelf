import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_REQUIRE_TEST_SUPABASE: String(
      process.env.VERCEL_ENV === "preview" ||
        process.env.VERCEL_GIT_COMMIT_REF === "preview/ui-check"
    ),
  },
};

export default nextConfig;
