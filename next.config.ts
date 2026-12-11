import type { NextConfig } from 'next'
const config: NextConfig = { turbopack:{root:process.cwd()}, devIndicators:false, agentRules:false, experimental:{agentUpgrade:false}, serverExternalPackages: ['@electric-sql/pglite'], outputFileTracingIncludes: {'/*':['./db/*.sql']} }
export default config