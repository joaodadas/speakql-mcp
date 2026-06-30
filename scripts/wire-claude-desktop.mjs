// Adds the speakql MCP server to Claude Desktop's config, preserving existing servers.
// Reads the API key / DB URL from speakql-mcp/.env (never prints secret values).
// Backs up the existing config to <file>.bak before writing.
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const cfgPath = join(homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
const repoDir = join(homedir(), 'Developer', 'speakql-mcp')
const serverEntry = join(repoDir, 'dist', 'index.js')

// --- read env from .env ---
const envText = readFileSync(join(repoDir, '.env'), 'utf8')
const env = {}
for (const line of envText.split('\n')) {
  if (!line || line.startsWith('#')) continue
  const i = line.indexOf('=')
  if (i === -1) continue
  env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
}
if (!env.ANTHROPIC_API_KEY || !env.DATABASE_URL) {
  console.error('❌ .env missing ANTHROPIC_API_KEY or DATABASE_URL')
  process.exit(1)
}

// --- load existing config (or start fresh) ---
let cfg = { mcpServers: {} }
if (existsSync(cfgPath)) {
  copyFileSync(cfgPath, cfgPath + '.bak')
  cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
  if (!cfg.mcpServers) cfg.mcpServers = {}
}

// --- add/replace the speakql entry ---
cfg.mcpServers.speakql = {
  command: process.execPath, // absolute path to node — avoids Claude Desktop PATH issues
  args: [serverEntry],
  env: {
    ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY,
    DATABASE_URL: env.DATABASE_URL,
  },
}

writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n')

console.log('✅ speakql adicionado ao Claude Desktop')
console.log('   node usado:', process.execPath)
console.log('   server:', serverEntry)
console.log('   MCP servers agora:', Object.keys(cfg.mcpServers).join(', '))
console.log('   backup:', existsSync(cfgPath + '.bak') ? cfgPath + '.bak' : '(config era novo, sem backup)')
