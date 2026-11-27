import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Shown at the bottom of Settings, so anyone can check they have the latest version.
  env: {
    APP_VERSION: (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7),
    APP_BUILT_AT: new Date().toISOString(),
  },
  // The reception posters read their fonts from disk: make sure the deployed route carries them.
  outputFileTracingIncludes: { "/properties/[id]/poster/[kind]": ["./src/assets/fonts/**"] },
  experimental: {
    // Bank alert emails (.eml) and complaint photos are uploaded through server actions. Photos are
    // shrunk on the phone first; Vercel itself caps a request at about 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
