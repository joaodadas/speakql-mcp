#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { registerTools } from './tools.js'

// On stdio, stdout is reserved for JSON-RPC. All logging MUST go to stderr.

function requireEnv(): void {
  const missing: string[] = []
  if (!process.env.ANTHROPIC_API_KEY) missing.push('ANTHROPIC_API_KEY')
  if (!process.env.DATABASE_URL) missing.push('DATABASE_URL')
  if (missing.length > 0) {
    console.error(`[speakql-mcp] Missing required env var(s): ${missing.join(', ')}`)
    console.error('[speakql-mcp] Set them in your MCP client config ("env" field) or your shell.')
    process.exit(1)
  }
}

async function main(): Promise<void> {
  requireEnv()

  const server = new McpServer({ name: 'speakql-mcp', version: '0.1.0' })
  registerTools(server)

  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('[speakql-mcp] running on stdio')
}

main().catch((err) => {
  console.error('[speakql-mcp] fatal:', err)
  process.exit(1)
})
