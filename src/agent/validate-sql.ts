// Defense-in-depth SQL validator — copied verbatim from speakql (covered by Vitest there).
// This is the second of three safety layers (prompt -> validator -> read-only DB role).

const FORBIDDEN_KEYWORDS = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|EXEC|EXECUTE)\b/i

const SENSITIVE_COLUMNS = [
  'password',
  'private_key',
  'public_key',
  'access_token',
  'refresh_token',
  'id_token',
  'confirmation_token',
  'stripe_customer_id',
  'stripe_subscription_id',
  'secret',
  'hash',
]

// Columns that should be checked without strict word boundaries (catch substrings)
const SENSITIVE_SUBSTRINGS = ['token']

export type ValidationResult = { valid: true } | { valid: false; error: string }

export function validateSQL(sql: string): ValidationResult {
  const trimmed = sql.trim()

  if (!trimmed.toUpperCase().startsWith('SELECT')) {
    return { valid: false, error: 'Only SELECT statements are allowed.' }
  }

  if (FORBIDDEN_KEYWORDS.test(trimmed)) {
    return { valid: false, error: 'Statement contains forbidden keywords.' }
  }

  if (/;\s*\S/.test(trimmed)) {
    return { valid: false, error: 'Multiple statements are not allowed.' }
  }

  for (const col of SENSITIVE_COLUMNS) {
    const pattern = new RegExp(`\\b${col}\\b`, 'i')
    if (pattern.test(trimmed)) {
      return { valid: false, error: `Query references sensitive column: ${col}` }
    }
  }

  for (const substring of SENSITIVE_SUBSTRINGS) {
    if (new RegExp(substring, 'i').test(trimmed)) {
      return { valid: false, error: `Query references sensitive column: ${substring}` }
    }
  }

  return { valid: true }
}

export function ensureLimit(sql: string, defaultLimit = 50): string {
  if (/\bLIMIT\b/i.test(sql)) {
    return sql
  }
  return `${sql.replace(/;?\s*$/, '')} LIMIT ${defaultLimit}`
}
