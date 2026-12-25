import type { NextConfig } from 'next'

const config: NextConfig = {
  turbopack: { root: process.cwd() },
  poweredByHeader:false,
  async headers() {
    return [{ source: '/:path*', headers: [
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'X-Frame-Options',value:'DENY'},
    ] }]
  },
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ['@electric-sql/pglite'],
  outputFileTracingExcludes: { '/*': ['./db/seed.sql','./db/*-demo.sql','./.data/**/*'] },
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
