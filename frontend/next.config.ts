import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A small server for the Docker image.
  output: "standalone",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // On the server, Caddy sends /api to the backend. This does the same while we develop.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.BACKEND_URL ?? "http://localhost:9000"}/api/:path*` }];
  },
};

export default nextConfig;
