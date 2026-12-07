import type { JSONSchemaType } from 'ajv'

export const MAX_FRAME_BYTES = 256 * 1024
const MAX_TASK_BYTES = 16 * 1024

export interface Analysis {
  summary: string
  evidence: string[]
  needsHumanReview: boolean
}

export const analysisSchema: JSONSchemaType<Analysis> = {
  type: 'object',
  properties: {
    summary: { type: 'string', minLength: 1, maxLength: 1000 },
    evidence: { type: 'array', maxItems: 8, items: { type: 'string', minLength: 1, maxLength: 500 } },
    needsHumanReview: { type: 'boolean' },
  },
  required: ['summary', 'evidence', 'needsHumanReview'],
  additionalProperties: false,
}

export type Incoming =
  | { kind: 'heartbeat' | 'ready' }
  | { kind: 'accepted' | 'error'; id: string }
  | { kind: 'event'; id: string; task?: string; leaseUntil: number }

export type Outgoing =
  | { kind: 'heartbeat' }
  | { kind: 'ack'; event_id: string }
  | { kind: 'result'; event_id: string; result_json: string }
  | { kind: 'failed'; event_id: string; error_message: string; retryable: boolean }

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function readTask(payload: unknown): string | undefined {
  if (typeof payload !== 'string' || Buffer.byteLength(payload) > MAX_TASK_BYTES) return
  try {
    const task = object(JSON.parse(payload))?.task
    if (typeof task === 'string' && task.trim()) return task
  } catch {
    // An addressed agent_task with invalid payload gets a fixed failure response.
  }
}

export function parseFrame(value: unknown, now: number): Incoming | undefined {
  const frame = object(value)
  if (!frame) return
  const id = frame.event_id
  if (frame.kind === 'heartbeat') return { kind: 'heartbeat' }
  if (frame.kind === 'accepted' && (id === undefined || id === '')) return { kind: 'ready' }
  if (typeof id !== 'string' || id.trim() !== id || !id || Buffer.byteLength(id) > 1024) return
  if (frame.kind === 'accepted' || frame.kind === 'error') return { kind: frame.kind, id }
  if (frame.kind !== 'event') return
  const event = object(frame.event)
  // Leave other event types to their intended consumer. ACK on a no-reply event would complete it.
  if (!event || event.event_id !== id || event.event_type !== 'agent_task' || event.reply_required !== true) return
  // The generated Authority includes lease_until. The documented minimal envelope omits it.
  const reportedLease = event.lease_until === undefined ? now + 30_000
    : typeof event.lease_until === 'string' ? Date.parse(event.lease_until) : NaN
  if (!Number.isFinite(reportedLease)) return
  return { kind: 'event', id, task: readTask(event.payload_json), leaseUntil: Math.min(now + 30_000, reportedLease) }
}
