// Smoke test: spawn the built server over stdio, speak MCP, and assert the 3 tools
// are registered. Does NOT need a real database or API key — listTools never runs handlers.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const serverPath = resolve(here, '../dist/index.js')

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [serverPath],
  env: {
    PATH: process.env.PATH ?? '',
    ANTHROPIC_API_KEY: 'dummy-key-for-smoke-test',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  },
})

const client = new Client({ name: 'smoke-test', version: '0.0.0' })
await client.connect(transport)

const { tools } = await client.listTools()
const names = tools.map((t) => t.name).sort()

for (const t of tools) {
  console.log(`  - ${t.name}: ${(t.description ?? '').slice(0, 70)}...`)
}

await client.close()

const expected = ['explain_sql', 'get_schema', 'query_database']
const ok = names.length === expected.length && expected.every((n) => names.includes(n))

if (!ok) {
  console.error(`\n❌ FAIL: expected ${JSON.stringify(expected)}, got ${JSON.stringify(names)}`)
  process.exit(1)
}
console.log('\n✅ PASS: speakql-mcp completes the MCP handshake and exposes all 3 tools.')
process.exit(0)
