import type { NextConfig } from "next";

// Every screen is per-user and read from the database on each request, so the
// app uses plain dynamic rendering (Cache Components stays off).
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
