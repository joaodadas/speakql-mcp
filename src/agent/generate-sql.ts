import Anthropic from '@anthropic-ai/sdk'
import { buildSystemPrompt } from './prompt.js'

export type SQLResult = { sql: string | null; explanation: string }

const MODEL = process.env.SPEAKQL_SQL_MODEL ?? 'claude-sonnet-4-6'

/**
 * Turns a natural-language question into a PostgreSQL SELECT query.
 * The schema DDL is sent as a cached system prompt (prompt caching) to keep token cost low
 * across repeated calls against the same database.
 */
export async function generateSQL(question: string, schemaDDL: string): Promise<SQLResult> {
  const client = new Anthropic()

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: [
      {
        type: 'text',
        text: buildSystemPrompt(schemaDDL),
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [{ role: 'user', content: question }],
  })

  const block = response.content[0]
  const text = block && block.type === 'text' ? block.text : ''

  const json = extractJson(text)
  if (!json) return { sql: null, explanation: 'Could not parse the model response into SQL.' }

  try {
    const parsed = JSON.parse(json) as SQLResult
    return { sql: parsed.sql ?? null, explanation: parsed.explanation ?? '' }
  } catch {
    return { sql: null, explanation: 'Could not parse the model response into SQL.' }
  }
}

/** Tolerates the model occasionally wrapping JSON in prose or code fences. */
function extractJson(text: string): string | null {
  const trimmed = text.trim()
  if (trimmed.startsWith('{')) return trimmed
  const match = trimmed.match(/\{[\s\S]*\}/)
  return match ? match[0] : null
}
