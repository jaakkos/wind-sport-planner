import { finlandApiKey } from "@/lib/map/finlandTiles";
import { MapPageClient } from "./map-page-client";

// The key is only known when the server runs, not when the image is built.
export const dynamic = "force-dynamic";

export default function MapPage() {
  return <MapPageClient hasFinlandMaps={finlandApiKey() !== null} />;
}
