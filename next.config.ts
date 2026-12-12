import type { NextConfig } from 'next'

const config: NextConfig = {
  turbopack: { root: process.cwd() },
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ['@electric-sql/pglite'],
  outputFileTracingIncludes: {
    '/*': ['./db/*.sql', './node_modules/@electric-sql/pglite/dist/**/*'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
}

export default config
