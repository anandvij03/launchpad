import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: __dirname,
  },
  experimental: {
    // needed for Convex file uploads in RSC context & optimal icon/utility tree-shaking
    optimizePackageImports: ["lucide-react", "@dnd-kit/core"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        source: "/portal/:path*",
        headers: [
          // Prevent secret recommender tokens in URL paths from leaking in Referer headers
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/8thsemapplications",
        destination: "/industry",
        permanent: true,
      },
      {
        source: "/8thsemapplications/:path*",
        destination: "/industry/:path*",
        permanent: true,
      },
      {
        source: "/error",
        destination: "/academia",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
