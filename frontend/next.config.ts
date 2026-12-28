import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins:[
    "engines-children-governmental-chronicles.trycloudflare.com"
  ],
 
  async redirects() {
    return [
      { source: "/users", destination: "/settings/users", permanent: false },
      { source: "/roles/:path*", destination: "/settings/roles/:path*", permanent: false },
      { source: "/settings/branches", destination: "/branches", permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.BACKEND_URL ?? "http://localhost:5000"}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
