# speakql-mcp

**Talk to your PostgreSQL database in plain language — from inside any MCP client.**

`speakql-mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server that lets
Claude Desktop, Cursor, Claude Code (or any MCP-compatible client) answer natural-language
questions about a PostgreSQL database. It turns a question into a **safe, read-only SQL query**,
runs it, and returns a human-readable answer **plus the exact SQL it executed** — a transparency
layer between a database and a non-technical person.

It is the MCP evolution of [**speakql**](https://github.com/joaodadas/speakql), a CLI that does
the same thing in a terminal. This server reuses speakql's battle-tested SQL-generation and
safety core, and adds **runtime schema introspection** so it works against *any* Postgres database,
not a baked-in schema.

```
        Without an MCP server                With speakql-mcp

   ┌─────────────┐                       ┌─────────────┐
   │   Claude    │   "can't see          │   Claude    │
   │  (Desktop)  │    your database"     │  (Desktop)  │
   └─────────────┘                       └──────┬──────┘
                                                │  MCP (stdio)
                                                ▼
                                         ┌─────────────┐
                                         │ speakql-mcp │
                                         └──────┬──────┘
                                                │  read-only SQL
                                                ▼
                                         ┌─────────────┐
                                         │  PostgreSQL │
                                         └─────────────┘
```

## Tools

| Tool | What it does |
|------|--------------|
| `query_database(question)` | NL → SQL → validate → execute → human answer **+ the SQL that ran** |
| `explain_sql(question)` | Shows the SELECT it *would* run, **without executing** it (preview / learn) |
| `get_schema()` | Returns the live schema (tables, columns, foreign keys) so the model knows what's queryable |

## How a query flows

```
question ─▶ ① generate SQL ─▶ ② validate ─▶ ③ execute ─▶ ④ format
            (Claude Sonnet)    (SELECT-only,   (read-only    (Claude Haiku,
                                blocks DELETE,   Postgres)     plain answer)
                                secrets, etc.)
```

## Security — three layers

Even though the model is instructed to behave, the server never trusts it:

| Layer | Protection |
|-------|-----------|
| **Prompt** | The model is told to generate only `SELECT` and to never touch sensitive columns. |
| **Validator** | Server-side code rejects `INSERT/UPDATE/DELETE/DROP/...`, multiple statements, and any reference to columns like `password`, `*_token`, `secret`, `hash`. |
| **Database** | Use a dedicated **read-only role** — even a query that slips through gets `permission denied`. |

Create a read-only role:

```sql
CREATE ROLE speakql_reader WITH LOGIN PASSWORD 'a_strong_password';
GRANT CONNECT ON DATABASE your_db TO speakql_reader;
GRANT USAGE ON SCHEMA public TO speakql_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO speakql_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO speakql_reader;
```

## Setup

### 1. Install & build

```bash
git clone https://github.com/joaodadas/speakql-mcp.git
cd speakql-mcp
npm install
npm run build
```

### 2. Try it against the demo database (optional)

```bash
createdb speakql_demo
psql speakql_demo -f demo/seed.sql       # "Aurora Coffee" — products, orders, customers
```

### 3. Add it to your MCP client

**Claude Desktop** — edit `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "speakql": {
      "command": "node",
      "args": ["/absolute/path/to/speakql-mcp/dist/index.js"],
      "env": {
        "ANTHROPIC_API_KEY": "sk-ant-...",
        "DATABASE_URL": "postgresql://speakql_reader:password@localhost:5432/speakql_demo"
      }
    }
  }
}
```

Restart Claude Desktop, then ask things like:

> *Which 5 products sold the most last month?*
> *What's our revenue by city?*
> *Who are the top 3 customers by total spend?*

## Configuration

| Env var | Required | Default | Notes |
|---------|----------|---------|-------|
| `ANTHROPIC_API_KEY` | yes | — | [console.anthropic.com](https://console.anthropic.com/) |
| `DATABASE_URL` | yes | — | Postgres connection string (read-only role recommended) |
| `SPEAKQL_SQL_MODEL` | no | `claude-sonnet-4-6` | Model for SQL generation |
| `SPEAKQL_FORMAT_MODEL` | no | `claude-haiku-4-5-20251001` | Model for formatting answers |

The schema is sent as a **cached system prompt** (Anthropic prompt caching), so repeated questions
against the same database stay cheap.

## Development

```bash
npm run typecheck     # tsc --noEmit
npm run build         # compile to dist/
node scripts/smoke.mjs   # spawn the server over MCP and assert the 3 tools register
```

## Tech

TypeScript · `@modelcontextprotocol/sdk` (stdio) · `@anthropic-ai/sdk` (Claude) · `postgres` (postgres.js) · Zod.

Built with [Claude Code](https://claude.com/claude-code). SQL-generation and safety core reused from
[speakql](https://github.com/joaodadas/speakql).

## License

MIT
