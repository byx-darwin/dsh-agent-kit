import { describeSecretRef, type KeyStoreOptions } from '@baoyx/dsh-agent-kit/secrets'
import { Config, checkConfig, TOKEN_REF } from './config.js'

export default {
  id: 'ncgo-agent-worker',
  label: 'ncgo Agent Worker',
  schema: Config,
  validate: checkConfig,
  service: 'ncgoAgentWorker',
  dependsOn: ['agent-kit-ws', 'agent-kit-agent-tasks'],
  fields: [
    { path: 'url', label: '事件流地址' },
    { path: 'tokenRef', label: 'Token 引用' },
    { path: 'provider', label: 'Agent provider' },
    { path: 'deadlineMs', label: '总时限（毫秒）', kind: 'number' },
    { path: 'maxInFlight', label: '最大在途任务数', kind: 'number' },
  ],
  secrets: [{ label: 'ncgo Worker Token', ref: TOKEN_REF, refFrom: 'tokenRef' }],
  async checks({ entry, keyStore }: { entry: { enabled: boolean; config: unknown }; keyStore: KeyStoreOptions }) {
    let config
    try {
      config = Config(entry.config as Parameters<typeof Config>[0])
    } catch {
      return [] // The existing config check reports the invalid fields.
    }
    const { configured } = await describeSecretRef(config.tokenRef, keyStore)
    return [{
      id: 'token', title: 'ncgo Worker Token',
      status: configured ? 'pass' : entry.enabled ? 'fail' : 'warn',
      detail: configured ? '凭据已配置' : '缺少 Worker Token',
      ...(configured ? {} : { fix: '在设置页写入 Worker Token，或设置对应的环境变量' }),
    }] as const
  },
} as const
