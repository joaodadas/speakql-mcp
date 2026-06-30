import Anthropic from '@anthropic-ai/sdk'
import { FORMAT_PROMPT } from './prompt.js'

const MODEL = process.env.SPEAKQL_FORMAT_MODEL ?? 'claude-haiku-4-5-20251001'

/**
 * Turns raw query rows into a human-readable answer. Non-streaming variant of speakql's
 * formatResponse — MCP tool results are returned whole, not token-streamed.
 */
export async function formatResponse(
  question: string,
  sql: string,
  rows: Record<string, unknown>[],
): Promise<string> {
  const client = new Anthropic()

  const preview =
    rows.length > 50
      ? JSON.stringify(rows.slice(0, 50), null, 2) + `\n... (${rows.length} rows total)`
      : JSON.stringify(rows, null, 2)

  const userContent = `User question: ${question}
SQL executed: ${sql}
Result (${rows.length} rows):
${preview}`

  const res = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    system: FORMAT_PROMPT,
    messages: [{ role: 'user', content: userContent }],
  })

  const block = res.content[0]
  return block && block.type === 'text' ? block.text : ''
}
