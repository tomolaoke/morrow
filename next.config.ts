import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // Pinned to this project. Without it, Turbopack walks up the tree and
    // picks up an unrelated lockfile in the user's home directory.
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
