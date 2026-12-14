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
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
