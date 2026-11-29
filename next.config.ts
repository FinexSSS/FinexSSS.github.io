import type { NextConfig } from "next";

// Static export for GitHub Pages (https://finexsss.github.io).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true, // /projects/khichuri/ -> projects/khichuri/index.html
  images: { unoptimized: true },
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
