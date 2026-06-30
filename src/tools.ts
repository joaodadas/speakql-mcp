import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { generateSQL } from './agent/generate-sql.js'
import { validateSQL, ensureLimit } from './agent/validate-sql.js'
import { formatResponse } from './agent/format-response.js'
import { getSchemaDDL, listTables } from './db/introspect.js'
import { getDb } from './db/client.js'

function errorResult(message: string) {
  return { content: [{ type: 'text' as const, text: message }], isError: true as const }
}

function textResult(text: string) {
  return { content: [{ type: 'text' as const, text }] }
}

export function registerTools(server: McpServer): void {
  // 1. Ask a question -> generate, validate, run, and explain.
  server.registerTool(
    'query_database',
    {
      title: 'Query database (natural language)',
      description:
        'Answer a natural-language question about the connected PostgreSQL database. ' +
        'Generates a safe, read-only SELECT query, runs it, and returns a human-readable answer ' +
        'PLUS the exact SQL that was executed.',
      inputSchema: {
        question: z
          .string()
          .describe('The question in plain language, e.g. "which 5 products sold the most last month?"'),
      },
    },
    async ({ question }) => {
      try {
        const schema = await getSchemaDDL()
        const { sql: rawSQL, explanation } = await generateSQL(question, schema)
        if (!rawSQL) return errorResult(`Could not generate a query: ${explanation}`)

        const validation = validateSQL(rawSQL)
        if (!validation.valid) {
          return errorResult(`Generated query rejected by safety validator: ${validation.error}`)
        }

        const finalSQL = ensureLimit(rawSQL)
        const db = getDb()

        let rows: Record<string, unknown>[]
        try {
          rows = await db.unsafe<Record<string, unknown>[]>(finalSQL)
        } catch (err) {
          return errorResult(`Database error: ${err instanceof Error ? err.message : String(err)}`)
        }

        const answer = await formatResponse(question, finalSQL, rows)
        return textResult(`${answer}\n\n---\nSQL executed:\n${finalSQL}\nRows returned: ${rows.length}`)
      } catch (err) {
        return errorResult(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`)
      }
    },
  )

  // 2. Preview the SQL without running it.
  server.registerTool(
    'explain_sql',
    {
      title: 'Explain SQL (no execution)',
      description:
        'Show the read-only SELECT query that would answer a natural-language question, WITHOUT ' +
        'executing it. Useful to preview or learn the SQL before running it.',
      inputSchema: {
        question: z.string().describe('The question in plain language.'),
      },
    },
    async ({ question }) => {
      try {
        const schema = await getSchemaDDL()
        const { sql: rawSQL, explanation } = await generateSQL(question, schema)
        if (!rawSQL) return errorResult(`Could not generate a query: ${explanation}`)

        const validation = validateSQL(rawSQL)
        const finalSQL = ensureLimit(rawSQL)
        const safety = validation.valid ? 'passed' : `REJECTED: ${validation.error}`

        return textResult(`Explanation: ${explanation}\n\nSQL:\n${finalSQL}\n\nSafety validator: ${safety}`)
      } catch (err) {
        return errorResult(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`)
      }
    },
  )

  // 3. Show the schema so the caller knows what can be queried.
  server.registerTool(
    'get_schema',
    {
      title: 'Get database schema',
      description:
        'Return the schema (tables, columns, foreign keys) of the connected PostgreSQL database, ' +
        'so you know what can be queried.',
    },
    async () => {
      try {
        const ddl = await getSchemaDDL()
        const tables = await listTables()
        return textResult(`Tables (${tables.length}): ${tables.join(', ')}\n\n${ddl}`)
      } catch (err) {
        return errorResult(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`)
      }
    },
  )
}
