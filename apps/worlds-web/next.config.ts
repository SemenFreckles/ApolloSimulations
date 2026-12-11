import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@apollo/sim-core", "@apollo/content", "@apollo/config", "three"],
  devIndicators: false,
};

export default config;
