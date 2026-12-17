import type { MetadataRoute } from "next";

// Lets residents and Dina add Jeeran to their home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Jeeran · جيران",
    short_name: "Jeeran",
    start_url: "/",
    display: "standalone",
    background_color: "#E9E8F2",
    theme_color: "#2B2D6E",
    // PNGs because Android and iOS ignore SVG for home screen icons.
    // The maskable one keeps the buildings inside Android's safe zone.
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
