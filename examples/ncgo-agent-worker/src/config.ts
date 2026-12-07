import z from '@deepseek-ai/schemastery'
import { validateUrl } from '@baoyx/dsh-agent-kit/ws'

export const TOKEN_REF = 'NCGO_AGENT_TOKEN'
export const Config = z.object({
  url: z.string().required(),
  tokenRef: z.string().pattern(/^[A-Za-z_][A-Za-z0-9_]*$/).default(TOKEN_REF),
  provider: z.string().pattern(/^[\w.-]{1,64}$/).required(),
  deadlineMs: z.natural().step(1).min(10_000).max(270_000).default(120_000),
  maxInFlight: z.natural().step(1).min(1).max(16).default(2),
})

export type WorkerConfig = ReturnType<typeof Config>

export function checkConfig(config: WorkerConfig): Array<{ path: string; message: string }> {
  try {
    const url = validateUrl(config.url)
    if (!url.username && !url.password && !url.search && !url.hash && url.pathname === '/api/v1/agent/stream') return []
  } catch {
    // Use the same fixed message for every invalid endpoint, without echoing its value.
  }
  return [{ path: 'url', message: 'Use wss://host/api/v1/agent/stream (ws:// only on loopback), without credentials, query or fragment' }]
}
