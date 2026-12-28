import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  outputFileTracingIncludes: {
    "/api/sarvam/doc-ai": ["./public/permits/*.png"],
  },
};

export default config;
