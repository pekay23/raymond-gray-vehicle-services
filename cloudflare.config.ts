import { bindings, defineConfig, defineWorker } from "cf/config";

const production = process.env.RG_CLOUDFLARE_PRODUCTION === "1";
const directStage = process.env.RG_VEHICLE_DIRECT_STAGE_CANDIDATE === "1";
if(production && directStage) throw Error("Stage direct candidate cannot build production");

export default defineConfig({
  worker: defineWorker({
    name: production ? "raymond-gray-vehicle-services" : "raymond-gray-vehicle-services-staging",
    entrypoint: production ? "./production-worker.ts" : directStage ? "./staging-direct-worker.ts" : "./staging-worker.ts",
    workersDev: !production,
    ...(production ? { domains: ["vehicleservices.raymond-gray.org"] } : {}),
    previewUrls: false,
    observability: directStage ? {enabled:false} : { enabled: true, traces: { enabled: true } },
    compatibilityDate: "2026-12-23",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: true,
    },
    ...(directStage ? {exports:{VehicleBookingDO:{type:"durable-object",storage:"sqlite"}}} : {}),
    env: {
      ASSETS: bindings.assets(),
      ...(production ? {} : { STAGING_ACCESS_TOKEN: bindings.secret() }),
      IMAGES: bindings.images(),
      ...(directStage ? {
        VEHICLE_BOOKINGS_STAGE:bindings.durableObject({worker:"raymond-gray-vehicle-services-staging",exportName:"VehicleBookingDO"}),
        VMMS_VEHICLE_SERVICES_API:bindings.worker({worker:"raymond-gray-vmms-api-staging",exportName:"VehicleServicesPrivate"}),
        VEHICLE_SERVICES_INTAKE_KEY_ID:bindings.secret(),
        VEHICLE_SERVICES_INTAKE_HMAC_SECRET:bindings.secret(),
        VEHICLE_STAGE_SMOKE_TOKEN:bindings.secret(),
        VEHICLE_STAGE_SMOKE_ISSUED_AT:bindings.secret(),
        VEHICLE_STAGE_SMOKE_EXPIRES_AT:bindings.secret(),
        VEHICLE_STAGE_FIXTURE_WRITE_TOKEN:bindings.secret(),
        VEHICLE_STAGE_FIXTURE_ALLOWLIST:bindings.secret(),
        VEHICLE_SERVICES_DIRECT_ENABLED:bindings.text("false"),
        VEHICLE_SERVICES_STAGE_SYNTHETIC_ONLY:bindings.text("false"),
        RG_GLOBAL_CSS_PATH:bindings.text(""),
      } : {}),
    },
  }),
});
