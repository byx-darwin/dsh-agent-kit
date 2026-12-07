import { Service, type Context } from '@deepseek-ai/cordis'
import { digest, isKitError, untrusted, type ServiceHealth } from '@baoyx/dsh-agent-kit'
import { resolveSecretRef, type KeyStoreOptions } from '@baoyx/dsh-agent-kit/secrets'
import type { AgentWsHandle, ConnectionState } from '@baoyx/dsh-agent-kit/ws'
import { Config, checkConfig, type WorkerConfig } from './config.js'
import { MAX_FRAME_BYTES, analysisSchema, parseFrame, type Incoming, type Outgoing } from './protocol.js'

const HEARTBEAT_MS = 30_000
const RECEIPT_MS = 5_000
const CACHE_TTL_MS = 10 * 60_000
const CACHE_LIMIT = 128

type Receipt = 'accepted' | 'error' | 'lost'
type Command = Exclude<Outgoing, { kind: 'heartbeat' }>
type EventFrame = Extract<Incoming, { kind: 'event' }>

interface Session {
  controller: AbortController
  pending: Map<string, (receipt: Receipt) => void>
  heartbeat: NodeJS.Timeout
  lastAuthorityAt: number
}

export default class NcgoAgentWorker extends Service {
  static Config = Config
  static inject = ['agentWs', 'agentTasks']

  private connection!: AgentWsHandle
  private session?: Session
  private readonly active = new Set<string>()
  private readonly results = new Map<string, { json: string; expiresAt: number }>()
  private state: ConnectionState = 'connecting'
  private detail = 'Connecting to ncgo'
  private missingToken = false

  constructor(ctx: Context, private readonly config: WorkerConfig) {
    super(ctx, 'ncgoAgentWorker')
    const errors = checkConfig(config)
    if (errors[0]) throw new Error(errors[0].message)
    ctx.effect(() => () => this.endSession(), 'ncgo-agent-worker')
    this.connection = ctx.agentWs.connect({
      url: config.url,
      headers: async () => {
        const credentials = ctx.get('credentials') as KeyStoreOptions['credentials']
        const token = (await resolveSecretRef(config.tokenRef, { credentials }))?.value
        this.missingToken = !token?.trim()
        if (!token?.trim()) throw new Error('ncgo Worker Token is missing')
        return { 'X-Agent-Token': token }
      },
      fatalCloseCodes: [4403, 4409],
      retryFatal: false,
      maxPayloadBytes: MAX_FRAME_BYTES,
      onStateChange: (state, reason) => this.onStateChange(state, reason),
      // Capture the connection generation when each frame is read, before the transport queues it.
      parse: (value) => ({ session: this.session, at: Date.now(), value }),
      onMessage: ({ session, at, value }) => {
        if (!session || this.session !== session) return
        const frame = parseFrame(value, at)
        if (frame) this.onFrame(session, frame, at)
      },
    })
  }

  health(): Pick<ServiceHealth, 'status' | 'detail'> {
    if (this.state === 'failed' || this.missingToken) {
      return { status: 'failed', detail: this.missingToken ? 'ncgo Worker Token is missing' : this.detail }
    }
    if (this.session && this.detail === 'ncgo Authority is responding') {
      return { status: 'ok', detail: `${this.detail}. ${this.active.size} task(s) in flight` }
    }
    return { status: 'degraded', detail: this.detail }
  }

  private onStateChange(state: ConnectionState, reason?: string): void {
    this.endSession()
    this.state = state
    this.detail = reason ?? `ncgo WebSocket: ${state}`
    if (state !== 'open') return
    this.detail = 'Waiting for ncgo Authority'
    const session: Session = {
      controller: new AbortController(),
      pending: new Map(),
      heartbeat: setInterval(() => this.heartbeat(session), HEARTBEAT_MS),
      lastAuthorityAt: performance.now(),
    }
    this.session = session
    this.heartbeat(session)
  }

  private endSession(): void {
    const session = this.session
    this.session = undefined
    if (!session) return
    clearInterval(session.heartbeat)
    session.controller.abort()
    for (const finish of session.pending.values()) finish('lost')
  }

  private resetSession(session: Session, detail: string): void {
    if (this.session !== session) return
    this.endSession()
    this.detail = detail
    this.connection.reconnect()
  }

  private heartbeat(session: Session): void {
    if (this.session !== session) return
    if (performance.now() - session.lastAuthorityAt >= 2 * HEARTBEAT_MS - 100) {
      this.resetSession(session, 'ncgo Authority heartbeat timed out')
      return
    }
    void this.connection.send({ kind: 'heartbeat' } satisfies Outgoing).catch(() => {
      this.resetSession(session, 'Unable to send ncgo heartbeat')
    })
  }

  private onFrame(session: Session, frame: Incoming, receivedAt: number): void {
    session.lastAuthorityAt = performance.now()
    this.detail = 'ncgo Authority is responding'
    if (frame.kind === 'accepted' || frame.kind === 'error') {
      session.pending.get(frame.id)?.(frame.kind)
    } else if (frame.kind === 'event') {
      // No second worker queue. Let Authority's lease expire if all slots are busy.
      if (this.active.has(frame.id) || this.active.size >= this.config.maxInFlight) return
      this.active.add(frame.id)
      void this.processEvent(session, frame, receivedAt)
        .catch(() => this.resetSession(session, 'ncgo event processing failed'))
        .finally(() => this.active.delete(frame.id))
    }
  }

  private request(session: Session, frame: Command, deadline: number): Promise<Receipt> {
    const remaining = Math.min(RECEIPT_MS, deadline - Date.now())
    if (this.session !== session || remaining <= 0) return Promise.resolve('lost')
    // Authority replies with event_id only. There must never be two commands awaiting a receipt for one ID.
    return new Promise((resolve) => {
      const finish = (receipt: Receipt) => {
        clearTimeout(timer)
        session.pending.delete(frame.event_id)
        resolve(receipt)
      }
      const timer = setTimeout(() => {
        this.resetSession(session, `ncgo ${frame.kind} receipt timed out`)
      }, remaining)
      session.pending.set(frame.event_id, finish)
      void this.connection.send(frame).catch(() => this.resetSession(session, `Unable to send ncgo ${frame.kind}`))
    })
  }

  private async processEvent(session: Session, event: EventFrame, receivedAt: number): Promise<void> {
    const event_id = event.id
    const deadline = receivedAt + this.config.deadlineMs
    const claimDeadline = Math.min(event.leaseUntil - 1000, deadline - RECEIPT_MS)
    if (Date.now() >= claimDeadline) return
    if (event.task === undefined) {
      await this.request(session, { kind: 'failed', event_id, error_message: 'invalid_task_payload', retryable: false }, claimDeadline)
      return
    }
    if (await this.request(session, { kind: 'ack', event_id }, claimDeadline) !== 'accepted' || this.session !== session) return

    const cached = this.results.get(event_id)
    if (cached && cached.expiresAt > Date.now()) {
      await this.request(session, { kind: 'result', event_id, result_json: cached.json }, deadline)
      return
    }
    this.results.delete(event_id)
    const remaining = deadline - RECEIPT_MS - Date.now()
    let response: Command
    if (remaining <= 0) {
      response = { kind: 'failed', event_id, error_message: 'task_deadline', retryable: true }
    } else {
      const budget = AbortSignal.timeout(remaining)
      const signal = AbortSignal.any([session.controller.signal, budget])
      try {
        const { output } = await this.ctx.agentTasks.run({
          provider: this.config.provider,
          title: 'ncgo read-only analysis',
          prompt: [
            'Analyze the supplied evidence. Summarize findings, list evidence, and flag uncertainty for human review. Do not modify files or external systems.',
            untrusted('ncgo-task', event.task),
          ],
          permissions: 'read-only',
          outputSchema: analysisSchema,
          signal,
          traceId: digest(event_id).sha256,
          redactProviderErrors: true,
        })
        if (this.session !== session) return
        if (budget.aborted || Date.now() >= deadline - RECEIPT_MS) {
          response = { kind: 'failed', event_id, error_message: 'task_deadline', retryable: true }
        } else {
          const result_json = JSON.stringify(output)
          this.cacheResult(event_id, result_json)
          response = { kind: 'result', event_id, result_json }
        }
      } catch (error) {
        if (this.session !== session) return
        const known = isKitError(error) && error.service === 'agentTasks' ? error : undefined
        const error_message = budget.aborted || Date.now() >= deadline - RECEIPT_MS ? 'task_deadline'
          : known?.code === 'invalid_output' ? 'invalid_output'
          : known?.code === 'unsupported_permissions' ? 'unsupported_permissions'
          : known?.code === 'queue_full' ? 'queue_full'
          : known?.code === 'timeout' ? 'task_deadline'
          : 'provider_failed'
        const retryable = error_message === 'task_deadline' || error_message === 'queue_full' ||
          (error_message === 'provider_failed' && known?.retryable === true)
        response = { kind: 'failed', event_id, error_message, retryable }
      }
    }
    await this.request(session, response, deadline)
  }

  private cacheResult(id: string, json: string): void {
    const now = Date.now()
    for (const [key, value] of this.results) {
      if (value.expiresAt > now && this.results.size < CACHE_LIMIT) break
      this.results.delete(key)
    }
    this.results.set(id, { json, expiresAt: now + CACHE_TTL_MS })
  }
}
