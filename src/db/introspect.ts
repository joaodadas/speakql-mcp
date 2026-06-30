import { getDb } from './client.js'

let cachedDDL: string | null = null

type ColumnRow = { column_name: string; is_nullable: string; udt_name: string }
type FkRow = { column_name: string; foreign_table: string; foreign_column: string }

/**
 * Introspects the connected database's public schema and renders it as a compact
 * CREATE TABLE DDL string for the model to reason about. Cached in memory after the
 * first call (call with forceRefresh=true to rebuild).
 *
 * This is the runtime version of speakql's build-time `scripts/generate-ddl.ts`,
 * which makes the MCP server work against ANY PostgreSQL database, not a baked-in schema.
 */
export async function getSchemaDDL(forceRefresh = false): Promise<string> {
  if (cachedDDL && !forceRefresh) return cachedDDL

  const sql = getDb()
  const tables = await sql<{ table_name: string }[]>`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `

  let ddl = ''
  for (const { table_name } of tables) {
    const columns = await sql<ColumnRow[]>`
      SELECT column_name, is_nullable, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ${table_name}
      ORDER BY ordinal_position
    `

    const fks = await sql<FkRow[]>`
      SELECT kcu.column_name,
             ccu.table_name  AS foreign_table,
             ccu.column_name AS foreign_column
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
      JOIN information_schema.constraint_column_usage ccu
        ON tc.constraint_name = ccu.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_name = ${table_name}
    `

    const fkMap = new Map<string, string>()
    for (const fk of fks) fkMap.set(fk.column_name, `${fk.foreign_table}(${fk.foreign_column})`)

    ddl += `-- ${table_name}\nCREATE TABLE ${table_name} (\n`
    const lines: string[] = []
    for (const col of columns) {
      let line = `  ${col.column_name} ${col.udt_name}`
      if (col.is_nullable === 'NO') line += ' NOT NULL'
      const ref = fkMap.get(col.column_name)
      if (ref) line += ` REFERENCES ${ref}`
      lines.push(line)
    }
    ddl += lines.join(',\n') + '\n);\n\n'
  }

  cachedDDL = ddl
  return ddl
}

/** Lists the names of base tables in the public schema. */
export async function listTables(): Promise<string[]> {
  const sql = getDb()
  const rows = await sql<{ table_name: string }[]>`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `
  return rows.map((r) => r.table_name)
}
