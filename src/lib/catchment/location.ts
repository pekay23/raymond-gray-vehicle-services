export type Location = {
  address: string;
  latitude: number | null;
  longitude: number | null;
  source: "search" | "pin" | "device" | "manual";
  capturedAt: string;
  accuracyMetres: number | null;
};
