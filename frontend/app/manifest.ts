import { asset } from "@/lib/site";
import type { MetadataRoute } from "next";

// Required by the static export.
export const dynamic = "force-static";

// Makes the site an app that phones and computers can install.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: asset("/"),
    name: "The Good Spot",
    short_name: "Good Spot",
    description: "Trouvez où vivre à mi-chemin, en vrais temps de trajet porte-à-porte.",
    lang: "fr",
    start_url: asset("/app/"),
    scope: asset("/"),
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    // In the "Share" list of Android phones, once installed: see lib/shared-listing.ts.
    share_target: {
      action: asset("/app/"),
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
    icons: [
      { src: asset("/icon.svg"), sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: asset("/icon-192.png"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: asset("/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: asset("/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
