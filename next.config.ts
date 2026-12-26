import type { NextConfig } from "next";

const cspHeader = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'",
  "img-src 'self' data: https: blob:",
  "font-src 'self' https://fonts.gstatic.com",
  "connect-src 'self' https://www.raymond-gray.org https://photon.komoot.io",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

// Review-only code update against the byte-identical already deployed stage asset bundle.
// Never pin the production/default build identity. The review artifact gate must verify every path and byte.
const stageAssetParity=process.env.RG_VEHICLE_STAGE_ASSET_PARITY_REVIEW==="1";
if(stageAssetParity&&(process.env.RG_VEHICLE_DIRECT_STAGE_CANDIDATE!=="1"||process.env.RG_CLOUDFLARE_PRODUCTION==="1"))throw Error("Stage asset parity review cannot build production/default code");
const nextConfig: NextConfig = {
  ...(stageAssetParity?{generateBuildId:async()=>"5a1cd4ab-a535-4a9b-9d3e-4711dc255493"}:{}),
  allowedDevOrigins: ["192.168.8.202"],
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [85],
    minimumCacheTTL: 14400,
  },
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    const headers = [
      {
        key: "X-Frame-Options",
        value: "SAMEORIGIN",
      },
      {
        key: "X-Content-Type-Options",
        value: "nosniff",
      },
      {
        key: "Referrer-Policy",
        value: "origin-when-cross-origin",
      },
      {
        key: "Permissions-Policy",
        value:
          "camera=(), microphone=(), geolocation=(self), payment=(), usb=(), interest-cohort=()",
      },
    ];

    // Skip strict CSP in development so Turbopack dev-mode assets and
    // inline styles/scripts load without console noise.
    if (!isDev) {
      headers.push({
        key: "Content-Security-Policy",
        value: cspHeader,
      });
      headers.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      });
    }

    return [
      {
        source: "/:path*",
        headers,
      },
    ];
  },
};

export default nextConfig;
