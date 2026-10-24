import type { NextConfig } from "next";

// Optional (sandbox only): extra origins allowed to reach the dev server when it
// runs behind a remote preview proxy, e.g. DEV_ALLOWED_ORIGINS="*.e2b.app".
// Unset → identical to the upstream empty config.
const devOrigins = (process.env.DEV_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = devOrigins.length ? { allowedDevOrigins: devOrigins } : {};

export default nextConfig;
