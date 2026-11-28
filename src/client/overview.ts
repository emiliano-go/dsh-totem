/** Fetches token-usage aggregates for the Overview page. */
import type { SettingsFormScope } from '@deepseek-ai/dsh-client-ui-primitives'

export type OverviewSource = 'all' | 'dsh' | 'opencode' | 'encoder'

export interface OverviewDay {
  date: string
  tokens: number
  input: number
  output: number
  cacheRead: number
  prompts: number
  sessions: number
}

export interface OverviewData {
  generatedAt: string
  source: OverviewSource
  totals: {
    tokens: number
    input: number
    output: number
    cacheRead: number
    prompts: number
    sessions: number
    activeDays: number
  }
  stats: {
    peak: { date: string; tokens: number }
    longestStreak: number
    currentStreak: number
    avgTokensPerDay: number
    avgPromptsPerDay: number
    avgTokensPerPrompt: number
    avgSessionTokens: number
  }
  models: { provider: string; model: string; tokens: number }[]
  days: OverviewDay[]
  import: {
    importedAt: string | null
    sources: { source: string; path: string; days: number; sessions: number }[]
  }
}

export type OverviewResult =
  | { ok: true; data: OverviewData }
  | { ok: false; reason: 'unauthorized' | 'missing-route' | 'offline' | 'error'; status?: number }

export interface KeyUsageMeter {
  status: string
  percent: number
  resetsAt: string | null
}

export interface KeyUsageData {
  provider: string
  generatedAt: string
  keys: {
    id: string
    masked: string
    state: 'usable' | 'suspended' | 'revoked'
    suspendedUntil: string | null
    usage: {
      rolling: KeyUsageMeter | null
      weekly: KeyUsageMeter | null
      monthly: KeyUsageMeter | null
    } | null
    error: string | null
  }[]
}

export type KeyUsageResult =
  | { ok: true; data: KeyUsageData }
  | { ok: false; reason: 'unauthorized' | 'missing-route' | 'offline' | 'error'; status?: number }

export type AddKeyResult =
  | { ok: true; data: KeyUsageData; added: boolean; masked: string }
  | { ok: false; reason: 'unauthorized' | 'missing-route' | 'offline' | 'error' | 'invalid'; status?: number; message?: string }

interface OverviewConfig {
  apiToken?: string
}

async function readResult(response: Response): Promise<OverviewResult> {
  if (response.status === 401 || response.status === 403) return { ok: false, reason: 'unauthorized', status: response.status }
  if (response.status === 404) return { ok: false, reason: 'missing-route', status: 404 }
  if (!response.ok) return { ok: false, reason: 'error', status: response.status }
  try {
    return { ok: true, data: await response.json() as OverviewData }
  } catch {
    return { ok: false, reason: 'error', status: response.status }
  }
}

async function readKeyUsageResult(response: Response): Promise<KeyUsageResult> {
  if (response.status === 401 || response.status === 403) return { ok: false, reason: 'unauthorized', status: response.status }
  if (response.status === 404) return { ok: false, reason: 'missing-route', status: 404 }
  if (!response.ok) return { ok: false, reason: 'error', status: response.status }
  try {
    return { ok: true, data: await response.json() as KeyUsageData }
  } catch {
    return { ok: false, reason: 'error', status: response.status }
  }
}

/** Loads the Host's usage overview through the authenticated `/totem` route. */
export class OverviewController {
  constructor(private readonly form: SettingsFormScope<OverviewConfig>) {}

  private token(): string {
    return (this.form.getSnapshot().value as OverviewConfig | undefined)?.apiToken?.trim() ?? ''
  }

  load = async (source: OverviewSource = 'all'): Promise<OverviewResult> => {
    const token = this.token()
    if (token.length === 0) return { ok: false, reason: 'unauthorized' }
    try {
      const response = await fetch(`/totem/overview?source=${encodeURIComponent(source)}`, {
        headers: { authorization: `Bearer ${token}` },
      })
      return await readResult(response)
    } catch {
      return { ok: false, reason: 'offline' }
    }
  }

  loadKeyUsage = async (): Promise<KeyUsageResult> => {
    const token = this.token()
    if (token.length === 0) return { ok: false, reason: 'unauthorized' }
    try {
      const response = await fetch('/totem/key-usage', {
        headers: { authorization: `Bearer ${token}` },
      })
      return await readKeyUsageResult(response)
    } catch {
      return { ok: false, reason: 'offline' }
    }
  }

  addKey = async (key: string): Promise<AddKeyResult> => {
    const token = this.token()
    if (token.length === 0) return { ok: false, reason: 'unauthorized' }
    try {
      const response = await fetch('/totem/key-usage', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ key }),
      })
      if (response.status === 400) {
        const error = await response.json().catch(() => ({})) as { error?: unknown; message?: unknown }
        return {
          ok: false,
          reason: 'invalid',
          status: 400,
          message: typeof error.message === 'string' ? error.message : typeof error.error === 'string' ? error.error : 'invalid key',
        }
      }
      if (response.status === 401 || response.status === 403) return { ok: false, reason: 'unauthorized', status: response.status }
      if (response.status === 404) return { ok: false, reason: 'missing-route', status: 404 }
      if (!response.ok) return { ok: false, reason: 'error', status: response.status }
      const body = await response.json() as { snapshot: KeyUsageData; added: boolean; masked: string }
      return { ok: true, data: body.snapshot, added: body.added, masked: body.masked }
    } catch {
      return { ok: false, reason: 'offline' }
    }
  }

  importHistory = async (): Promise<OverviewResult> => {
    const token = this.token()
    if (token.length === 0) return { ok: false, reason: 'unauthorized' }
    try {
      const response = await fetch('/totem/overview/import', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: '{}',
      })
      return await readResult(response)
    } catch {
      return { ok: false, reason: 'offline' }
    }
  }
}
