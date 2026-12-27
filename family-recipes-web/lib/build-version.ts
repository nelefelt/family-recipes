import type { NextConfig } from "next";

// The deploy smoke test compares this header with the commit it deployed, so an old container
// that is still serving during a zip deploy cannot pass for the new build (docs/deploy.md).
export const BUILD_VERSION_HEADER = "X-Build-Version";

type Headers = Awaited<ReturnType<NonNullable<NextConfig["headers"]>>>;

// CI sets BUILD_VERSION to the commit SHA for `npm run build`. Next.js evaluates headers() at
// build time, so the value is baked into the build. It is not NEXT_PUBLIC_*, so it never reaches
// the browser bundle. Without it (local, E2E) no header is sent.
export function buildVersionHeaders(buildVersion: string | undefined): Headers {
  const value = buildVersion?.trim();
  if (!value) {
    return [];
  }

  return [
    {
      source: "/:path*",
      headers: [{ key: BUILD_VERSION_HEADER, value }],
    },
  ];
}
