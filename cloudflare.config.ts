import { bindings, defineConfig, defineWorker } from "cf/config";

const production = process.env.RG_CLOUDFLARE_PRODUCTION === "1";

export default defineConfig({
  worker: defineWorker({
    name: production ? "raymond-gray-vehicle-services" : "raymond-gray-vehicle-services-staging",
    entrypoint: production ? "./production-worker.ts" : "./staging-worker.ts",
    workersDev: !production,
    ...(production ? { domains: ["vehicleservices.raymond-gray.org"] } : {}),
    previewUrls: false,
    observability: { enabled: true, traces: { enabled: true } },
    compatibilityDate: "2026-12-23",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: true,
    },
    env: {
      ASSETS: bindings.assets(),
      ...(production ? {} : { STAGING_ACCESS_TOKEN: bindings.secret() }),
      IMAGES: bindings.images(),
    },
  }),
});
