// Verifies runtime schema introspection against a real database (no API key needed).
process.env.DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://joaovitordadas@localhost:5432/speakql_demo'

const { getSchemaDDL, listTables } = await import('../dist/db/introspect.js')

const tables = await listTables()
console.log('Tables:', tables.join(', '))

const ddl = await getSchemaDDL()
console.log('\n--- introspected DDL (first 900 chars) ---\n')
console.log(ddl.slice(0, 900))

process.exit(0)
