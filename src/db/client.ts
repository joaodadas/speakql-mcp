import postgres from 'postgres'

let _sql: ReturnType<typeof postgres> | null = null

/**
 * Lazily creates a single pooled PostgreSQL connection from DATABASE_URL.
 * `prepare: false` keeps it compatible with transaction-mode poolers (Supabase / PgBouncer).
 */
export function getDb() {
  if (_sql) return _sql

  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error('DATABASE_URL is not set. Point it at your PostgreSQL database (a read-only role is strongly recommended).')
  }

  _sql = postgres(url, {
    prepare: false,
    max: 5,
    idle_timeout: 20,
  })
  return _sql
}
