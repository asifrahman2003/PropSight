/**
 * File: src/pages/AskPage.tsx
 * Author: Asifur Rahman
 * Purpose: Ask PropSight: chat with the AI analyst, with live lookups, saved answers and quotas.
 */

/**
 * Ask PropSight — the AI analyst (/ask).
 *
 * Answers stream from POST /agent/chat (backend/analyst.py): each data lookup
 * appears as it runs, then the answer text. Guests get a few questions a day;
 * suggested questions can show saved real answers (npm run record:examples).
 */
import { ArrowRight, Check, ChevronDown, ChevronUp, Copy, Square } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import { Link } from 'react-router-dom'
import remarkGfm from 'remark-gfm'
import { AnswerChart } from '../components/charts/AnswerChart'
import { AskMark } from '../components/layout/Navbar'
import { StableLabel } from '../components/ui/StableLabel'
import recordedExamples from '../data/analystExamples.json'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { fmtDay } from '../lib/format'
import { agentApi, type AgentEvals, type AgentEvent, type AgentStatus, type AnalystChart, type ChatTurn } from '../services/agentApi'
import { ApiError } from '../services/apiClient'

/* Types ----------------------------------------------------------------- */

type ToolPart = {
  kind: 'tool'
  id: string
  label: string
  detail: string
  state: 'running' | 'ok' | 'error'
  // Kept so the lookup can be sent back with this answer as later context.
  name?: string
  input?: Record<string, unknown>
  result?: string
}
type TextPart = { kind: 'text'; text: string }
/** A chart drawn by the chart_history lookup with the same id. */
type ChartPart = { kind: 'chart'; id: string; chart: AnalystChart }

type AssistantTurn = {
  role: 'assistant'
  parts: Array<ToolPart | TextPart | ChartPart>
  error?: string
  costUsd?: number
  done: boolean
  /** Set for a saved example answer: the day it was recorded. */
  recordedAt?: string
}
type Turn = { role: 'user'; text: string } | AssistantTurn

/** Real answers saved by `npm run record:examples` (backend/record_examples.py). */
type RecordedExample = {
  question: string
  costUsd: number
  /** When this answer was recorded; older files only date the whole set. */
  recordedAt?: string
  parts: Array<
    | TextPart
    | ChartPart
    | { kind: 'tool'; id: string; name: string; label: string; input: Record<string, unknown>; ok: boolean; result?: string | null }
  >
}

const RECORDED = recordedExamples as unknown as { recordedAt: string | null; examples: RecordedExample[] }

const STORAGE_KEY = 'propsight.ask.conversation'

// Keep in step with QUESTIONS in backend/record_examples.py.
const STARTERS = [
  { code: 'Q-01', tag: 'Deals', text: 'Which 5 cities cash-flow best right now with 25% down?' },
  { code: 'Q-02', tag: 'Chart', text: 'Chart rents in Austin, Dallas and San Antonio since 2015.' },
  { code: 'Q-03', tag: 'Forecast', text: "What's the 3-month forecast for Phoenix, and how accurate has it been?" },
  { code: 'Q-04', tag: 'Affordability', text: 'Where in Florida are renters most cost-burdened?' },
]

/* Helpers --------------------------------------------------------------- */

const exampleFor = (question: string) =>
  RECORDED.recordedAt ? RECORDED.examples.find((example) => example.question === question) : undefined

const loadConversation = (): Turn[] => {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    // A reload mid-answer leaves an unfinished turn; mark it finished.
    return saved
      ? (JSON.parse(saved) as Turn[]).map((turn) =>
          turn.role === 'assistant' && !turn.done ? { ...turn, done: true, error: turn.error ?? 'This answer was interrupted.' } : turn,
        )
      : []
  } catch {
    return []
  }
}

/** A short description of a tool call's main settings. */
const describeInput = (input: Record<string, unknown>) =>
  Object.entries(input)
    .filter(([, value]) => value !== null && value !== '' && (typeof value !== 'object' || Array.isArray(value)))
    .slice(0, 4)
    .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${Array.isArray(value) ? value.join(', ') : String(value)}`)
    .join(' · ')

/** "saint-louis-mo" -> "Saint Louis, MO" */
const marketName = (id: string) => {
  const parts = id.split('-')
  const state = parts.pop()?.toUpperCase() ?? ''
  return `${parts.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}, ${state}`
}

/** Market ids a lookup was about. */
const marketIdsOf = (part: ToolPart): string[] => {
  const input = part.input ?? {}
  const ids = [input.market_id, ...(Array.isArray(input.market_ids) ? input.market_ids : [])]
  return ids.filter((id): id is string => typeof id === 'string' && /^[a-z0-9-]+-[a-z]{2}$/.test(id))
}

const answerText = (turn: AssistantTurn) =>
  turn.parts
    .filter((part): part is TextPart => part.kind === 'text')
    .map((part) => part.text)
    .join('')

const toolParts = (turn: AssistantTurn) => turn.parts.filter((part): part is ToolPart => part.kind === 'tool')

const chartParts = (turn: AssistantTurn) => turn.parts.filter((part): part is ChartPart => part.kind === 'chart')

const markdownComponents: Components = {
  a: ({ href, children }) =>
    href?.startsWith('/') ? (
      <Link to={href} className="font-medium text-ps-ink underline underline-offset-4 hover:decoration-ps-accent">
        {children}
      </Link>
    ) : (
      <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-4">
        {children}
      </a>
    ),
  p: ({ children }) => <p className="mb-4 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-4 list-[square] space-y-1.5 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="mb-4 list-decimal space-y-1.5 pl-5">{children}</ol>,
  strong: ({ children }) => <strong className="font-semibold text-ps-ink">{children}</strong>,
  h2: ({ children }) => <h3 className="mb-2 mt-5 text-[20px] font-semibold tracking-[-0.01em] text-ps-ink">{children}</h3>,
  h3: ({ children }) => <h3 className="mb-2 mt-5 text-[18px] font-semibold text-ps-ink">{children}</h3>,
  table: ({ children }) => (
    <div className="thin-scrollbar mb-4 max-w-full overflow-x-auto border border-ps-ink">
      <table className="w-full min-w-[480px] border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="ps-mono bg-ps-ink text-[11px] uppercase tracking-[0.08em] text-ps-dark-text">{children}</thead>,
  th: ({ children }) => <th className="px-3.5 py-2.5 text-left font-medium">{children}</th>,
  tr: ({ children }) => <tr className="border-b border-ps-line last:border-b-0">{children}</tr>,
  td: ({ children }) => <td className="ps-mono px-3.5 py-2.5 text-ps-ink">{children}</td>,
  code: ({ children }) => <code className="ps-mono bg-ps-surface px-1 py-0.5 text-[0.9em]">{children}</code>,
  em: ({ children }) => <em className="text-ps-muted">{children}</em>,
}

/* Page ------------------------------------------------------------------ */

export const AskPage = () => {
  useDocumentTitle('Ask PropSight, the AI housing market analyst')
  const [status, setStatus] = useState<AgentStatus | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [evals, setEvals] = useState<AgentEvals | null>(null)
  const [turns, setTurns] = useState<Turn[]>(loadConversation)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)

  const refreshStatus = useCallback(() => {
    agentApi
      .getStatus()
      .then((next) => {
        setStatus(next)
        setStatusError(null)
      })
      .catch((error: unknown) => setStatusError(error instanceof Error ? error.message : 'Could not reach PropSight.'))
  }, [])

  useEffect(() => {
    refreshStatus()
  }, [refreshStatus])

  useEffect(() => {
    let cancelled = false
    agentApi
      .getEvals()
      .then((result) => {
        if (!cancelled) setEvals(result)
      })
      // Optional: the rail simply leaves the panel out.
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(turns))
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [turns])

  useEffect(() => () => abortRef.current?.abort(), [])

  // Apply a change to the answer being streamed (always the last turn).
  const updateAnswer = (change: (turn: AssistantTurn) => Partial<AssistantTurn>) =>
    setTurns((current) => {
      const last = current[current.length - 1]
      if (!last || last.role !== 'assistant') return current
      return [...current.slice(0, -1), { ...last, ...change(last) }]
    })

  const handleEvent = (event: AgentEvent) => {
    switch (event.type) {
      case 'text':
        updateAnswer((turn) => {
          const parts = [...turn.parts]
          const last = parts[parts.length - 1]
          if (last?.kind === 'text') parts[parts.length - 1] = { ...last, text: last.text + event.text }
          else parts.push({ kind: 'text', text: event.text })
          return { parts }
        })
        break
      case 'tool':
        updateAnswer((turn) => ({
          parts: [
            ...turn.parts,
            { kind: 'tool', id: event.id, label: event.label, detail: describeInput(event.input), state: 'running', name: event.name, input: event.input },
          ],
        }))
        break
      case 'tool_done':
        updateAnswer((turn) => ({
          parts: turn.parts.map((part) =>
            part.kind === 'tool' && part.id === event.id ? { ...part, state: event.ok ? 'ok' : 'error', result: event.result } : part,
          ),
        }))
        break
      case 'chart':
        updateAnswer((turn) => ({ parts: [...turn.parts, { kind: 'chart', id: event.id, chart: event.chart }] }))
        break
      case 'error':
        updateAnswer(() => ({ error: event.message }))
        break
      case 'done':
        updateAnswer(() => ({ done: true, costUsd: event.costUsd }))
        break
    }
  }

  const remaining = status?.usedToday != null ? Math.max(0, status.dailyLimit - status.usedToday) : null
  const canAsk = Boolean(status?.available && (status.signedIn || status.guest) && remaining !== 0)

  const ask = async (question: string) => {
    const text = question.trim()
    if (!text || busy || !canAsk) return

    const history: ChatTurn[] = [
      ...turns
        .filter((turn) => turn.role === 'user' || (turn.done && !turn.error))
        .map(
          (turn): ChatTurn =>
            turn.role === 'user'
              ? { role: 'user', content: turn.text }
              : {
                  role: 'assistant',
                  content: answerText(turn),
                  // Which lookups produced this answer, so a follow-up
                  // ("where did these numbers come from?") is answered truthfully.
                  lookups: toolParts(turn)
                    .filter((part) => part.state === 'ok' && part.name)
                    .map((part) => ({ name: part.name as string, input: part.input ?? {}, result: part.result })),
                },
        )
        .filter((turn) => turn.content.trim()),
      { role: 'user', content: text },
    ]

    setTurns((current) => [...current, { role: 'user', text }, { role: 'assistant', parts: [], done: false }])
    setDraft('')
    setBusy(true)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      await agentApi.chat(history, handleEvent, controller.signal)
    } catch (error) {
      const message = controller.signal.aborted
        ? 'Stopped.'
        : error instanceof ApiError || error instanceof Error
          ? error.message
          : 'Something went wrong.'
      updateAnswer(() => ({ error: message }))
    } finally {
      updateAnswer(() => ({ done: true }))
      setBusy(false)
      abortRef.current = null
      refreshStatus()
    }
  }

  // A saved answer appears instantly and costs no question; follow-ups are live.
  const showExample = (example: RecordedExample) =>
    setTurns((current) => [
      ...current,
      { role: 'user', text: example.question },
      {
        role: 'assistant',
        done: true,
        costUsd: example.costUsd,
        recordedAt: example.recordedAt ?? RECORDED.recordedAt ?? undefined,
        parts: example.parts.map((part) =>
          part.kind === 'text' || part.kind === 'chart'
            ? part
            : {
                kind: 'tool',
                id: part.id,
                label: part.label,
                detail: describeInput(part.input),
                state: part.ok ? 'ok' : 'error',
                name: part.name,
                input: part.input,
                result: part.result ?? undefined,
              },
        ),
      },
    ])

  const disabledReason = !status
    ? 'Loading…'
    : !status.available
      ? 'The AI analyst is not available on this server'
      : status.guest && remaining === 0
        ? `You’ve used today’s guest questions; sign in for ${status.signedInDailyLimit} a day`
        : !status.signedIn && !status.guest
          ? 'Sign in to ask a question'
          : remaining === 0
            ? 'You’ve used today’s questions; they reset at midnight UTC'
            : null

  const sessionMarkets = [
    ...new Set(turns.flatMap((turn) => (turn.role === 'assistant' ? toolParts(turn).flatMap(marketIdsOf) : []))),
  ]
  const started = turns.length > 0

  return (
    <div className="flex flex-wrap items-start gap-8">
      {/* Main column */}
      <div className="flex min-w-0 flex-[999_1_640px] flex-col gap-6">
        {statusError ? <Notice tone="error">{statusError}</Notice> : null}
        {status && !status.available ? (
          <Notice>The AI analyst isn’t set up on this server yet. The rest of PropSight works as usual.</Notice>
        ) : null}

        {!started ? (
          <>
            <header className="flex flex-col gap-3">
              <Eyebrow>AI analyst</Eyebrow>
              <h1 className="text-[40px] font-semibold leading-none tracking-[-0.04em] md:text-[56px]">Ask PropSight</h1>
              <p className="max-w-[640px] text-[17px] leading-normal text-ps-ink-2">
                Questions about U.S. housing markets, answered from PropSight’s own data. Every figure comes from a data lookup you
                can see, with its source.
              </p>
            </header>

            <Composer
              large
              value={draft}
              onChange={setDraft}
              onSubmit={() => void ask(draft)}
              disabledReason={disabledReason}
              busy={busy}
              model={status?.model}
            />

            <section className="flex flex-col gap-3">
              <span className="ps-eyebrow">Start with a question</span>
              <div className="grid grid-cols-1 border border-ps-ink bg-ps-surface sm:grid-cols-2">
                {STARTERS.map((starter, index) => {
                  const example = exampleFor(starter.text)
                  return (
                    <button
                      key={starter.code}
                      type="button"
                      disabled={!example && !canAsk}
                      onClick={() => (example ? showExample(example) : void ask(starter.text))}
                      className={[
                        'ps-focus group flex flex-col gap-2.5 border-ps-line p-5 text-left transition-colors hover:bg-ps-field disabled:cursor-not-allowed disabled:opacity-50',
                        index % 2 === 0 ? 'sm:border-r' : '',
                        index < 3 ? 'border-b' : '',
                        index === 2 ? 'sm:border-b-0' : '',
                      ].join(' ')}
                    >
                      <span className="ps-mono flex w-full justify-between text-[11px] uppercase tracking-[0.1em] text-ps-muted">
                        <span>
                          {starter.code} · {starter.tag}
                          {example ? ' · saved answer' : ''}
                        </span>
                        <ArrowRight size={14} aria-hidden="true" className="text-ps-ink transition-transform group-hover:translate-x-0.5" />
                      </span>
                      <span className="text-[17px] leading-snug">{starter.text}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-ps-ink pb-4">
              <Eyebrow>AI analyst · session</Eyebrow>
              <button
                type="button"
                onClick={() => setTurns([])}
                disabled={busy}
                className="ps-focus h-10 border border-ps-ink px-3.5 text-sm font-medium ps-sweep disabled:opacity-50"
              >
                New question
              </button>
            </div>

            <ol className="flex flex-col gap-10" aria-live="polite">
              {turns.map((turn, index) =>
                turn.role === 'user' ? (
                  <li key={index}>
                    <UserTurn index={turns.slice(0, index + 1).filter((item) => item.role === 'user').length} text={turn.text} />
                  </li>
                ) : (
                  <li key={index}>
                    <AnalystTurn turn={turn} />
                  </li>
                ),
              )}
            </ol>
            <div ref={endRef} />

            {/* Pinned composer */}
            <div className="sticky bottom-0 z-10 -mx-1 bg-ps-bg px-1 pb-4 pt-3">
              <Composer
                value={draft}
                onChange={setDraft}
                onSubmit={() => void ask(draft)}
                onStop={() => abortRef.current?.abort()}
                disabledReason={disabledReason}
                busy={busy}
                model={status?.model}
                placeholder="Ask a follow-up…"
                remaining={remaining}
                limit={status?.dailyLimit}
                guest={status?.guest}
              />
            </div>
          </>
        )}
      </div>

      {/* Rail */}
      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
        {status?.available && (status.guest || status.signedIn) && remaining != null ? (
          <QuotaPanel remaining={remaining} limit={status.dailyLimit} guest={status.guest} signedInLimit={status.signedInDailyLimit} />
        ) : status && !status.signedIn && !status.guest ? (
          <RailPanel label="Account">
            <div className="flex flex-col gap-3 p-[18px]">
              <p className="text-sm text-ps-ink-2">Sign in to ask the analyst. Each account gets {status.signedInDailyLimit} questions a day.</p>
              <Link to="/login" className="ps-focus flex h-11 items-center justify-center bg-ps-ink text-sm font-semibold text-white ps-sweep-dark">
                Sign in
              </Link>
            </div>
          </RailPanel>
        ) : null}

        {sessionMarkets.length ? (
          <RailPanel label="Markets in this session">
            {sessionMarkets.map((id, index) => (
              <Link
                key={id}
                to={`/market/${id}`}
                className={`ps-focus flex items-center justify-between px-[18px] py-3.5 hover:bg-ps-field ${
                  index < sessionMarkets.length - 1 ? 'border-b border-ps-line' : ''
                }`}
              >
                <span className="font-semibold">{marketName(id)}</span>
                <span className="ps-mono text-sm">→</span>
              </Link>
            ))}
          </RailPanel>
        ) : (
          <RailPanel label="How answers work">
            {[
              'Your question is turned into data lookups against PropSight’s market data.',
              'Each lookup is shown as it runs, with what it looked up.',
              'The answer uses only figures from those lookups, each with its source and date.',
            ].map((text, index) => (
              <div key={text} className={`flex gap-3.5 px-[18px] py-3.5 ${index < 2 ? 'border-b border-ps-line' : ''}`}>
                <span className="ps-mono text-[13px] text-ps-ink">{String(index + 1).padStart(2, '0')}</span>
                <span className="text-sm leading-normal">{text}</span>
              </div>
            ))}
          </RailPanel>
        )}
        {evals ? (
          <RailPanel label="Tested">
            <Link to="/methodology#evals" className="ps-focus group flex items-center justify-between gap-3 px-[18px] py-3.5 hover:bg-ps-field">
              <span className="flex flex-col gap-0.5">
                <span className="ps-mono text-[28px] leading-none">
                  {evals.passed}/{evals.cases}
                </span>
                <span className="text-[13px] text-ps-ink-2">graded questions passed · {fmtDay(evals.ranAt)}</span>
              </span>
              <span className="ps-arrow ps-mono text-sm" aria-hidden="true">
                →
              </span>
            </Link>
          </RailPanel>
        ) : null}
        <p className="ps-mono text-xs leading-relaxed text-ps-muted">
          Answers use only figures from the lookups shown. For research and educational use; not investment advice.
        </p>
      </aside>
    </div>
  )
}

/* Pieces ---------------------------------------------------------------- */

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="ps-eyebrow flex items-center gap-2.5">
      <span aria-hidden="true" className="h-2 w-2 bg-ps-accent" />
      {children}
    </span>
  )
}

function Notice({ tone = 'info', children }: { tone?: 'info' | 'error'; children: ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : undefined}
      className={`border bg-ps-field px-5 py-4 text-[15px] leading-relaxed ${tone === 'error' ? 'border-ps-neg text-ps-neg' : 'border-ps-ink text-ps-ink-2'}`}
    >
      {children}
    </p>
  )
}

function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  disabledReason,
  busy,
  model,
  large,
  placeholder = 'Ask about prices, rents, deals, forecasts…',
  remaining,
  limit,
  guest,
}: {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  onStop?: () => void
  disabledReason: string | null
  busy: boolean
  model?: string
  large?: boolean
  placeholder?: string
  remaining?: number | null
  limit?: number
  guest?: boolean
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const disabled = Boolean(disabledReason)

  // Grow with the text, up to about 8 lines.
  useEffect(() => {
    const element = ref.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 220)}px`
  }, [value])

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      onSubmit()
    }
  }

  const submitButton =
    busy && onStop ? (
      <button
        type="button"
        onClick={onStop}
        className="ps-focus flex h-12 shrink-0 items-center justify-center gap-2 border border-ps-ink bg-ps-surface px-5 font-semibold ps-sweep"
      >
        <Square size={14} aria-hidden="true" /> Stop
      </button>
    ) : (
      <button
        type="submit"
        disabled={disabled || busy || !value.trim()}
        aria-label="Ask"
        className={`ps-focus flex h-12 shrink-0 items-center justify-center gap-2.5 border border-ps-ink bg-ps-accent font-semibold text-ps-ink transition ps-sweep-accent disabled:cursor-not-allowed disabled:bg-ps-track disabled:text-ps-muted ${
          large ? 'px-[22px]' : 'w-12 sm:w-auto sm:px-[22px]'
        }`}
      >
        <span className={large ? '' : 'hidden sm:inline'}>Ask</span>
        <ArrowRight size={18} aria-hidden="true" />
      </button>
    )

  const form = (children: ReactNode, className: string) => (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
      className={`${className} border border-ps-ink bg-ps-field focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ps-accent`}
    >
      {children}
    </form>
  )

  if (large) {
    return form(
      <>
        <div className="ps-mono flex items-center justify-between border-b border-ps-ink bg-ps-surface px-4 py-2.5 text-[11px] uppercase tracking-[0.1em] text-ps-muted">
          <span>Query</span>
          <span>{model ? `Model · ${model}` : ''}</span>
        </div>
        <label htmlFor="ask-input" className="ps-sr-only">
          Ask about prices, rents, deals or forecasts
        </label>
        <textarea
          id="ask-input"
          ref={ref}
          rows={4}
          maxLength={2000}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={disabledReason ?? placeholder}
          disabled={disabled}
          className="min-h-[120px] resize-none bg-transparent px-4 py-[18px] text-lg leading-normal outline-none placeholder:text-ps-muted disabled:cursor-not-allowed"
        />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ps-line py-2.5 pl-4 pr-2.5">
          <span className="ps-mono text-xs text-ps-muted">Enter to ask · Shift + Enter for a new line</span>
          {submitButton}
        </div>
      </>,
      'flex flex-col',
    )
  }

  return form(
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <label htmlFor="ask-followup" className="ps-sr-only">
          Ask a follow-up
        </label>
        <textarea
          id="ask-followup"
          ref={ref}
          rows={1}
          maxLength={2000}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={disabledReason ?? placeholder}
          disabled={disabled}
          className="resize-none bg-transparent py-2 text-[17px] outline-none placeholder:text-ps-muted disabled:cursor-not-allowed"
        />
        <span className="ps-mono text-[11px] uppercase text-ps-muted">
          {[model, remaining != null && limit ? `${remaining} of ${limit} ${guest ? 'guest ' : ''}questions left today` : null, 'Research use only']
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      {submitButton}
    </>,
    'flex items-end gap-2.5 py-2.5 pl-4 pr-2.5',
  )
}

function UserTurn({ index, text }: { index: number; text: string }) {
  return (
    <section aria-label="Your question" className="flex flex-col items-end gap-2">
      <span className="ps-mono text-[11px] uppercase tracking-[0.12em] text-ps-muted">You · Q-{String(index).padStart(2, '0')}</span>
      <div className="max-w-[560px] whitespace-pre-wrap bg-ps-ink px-[18px] py-3.5 text-[17px] leading-normal text-white">{text}</div>
    </section>
  )
}

function AnalystTurn({ turn }: { turn: AssistantTurn }) {
  const [showLookups, setShowLookups] = useState(true)
  const [copied, setCopied] = useState(false)
  const lookups = toolParts(turn)
  const charts = chartParts(turn)
  const text = answerText(turn)
  const failed = lookups.filter((part) => part.state === 'error').length
  const running = lookups.some((part) => part.state === 'running')
  const markets = [...new Set(lookups.flatMap(marketIdsOf))]

  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <section aria-label="PropSight answer" className="flex flex-col gap-3.5">
      <span className="ps-mono flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-ps-muted">
        <AskMark size={14} />
        PropSight analyst
        {turn.recordedAt ? <span className="normal-case tracking-normal">· saved answer, recorded {fmtDay(turn.recordedAt)}</span> : null}
      </span>

      {!turn.done && turn.parts.length === 0 ? <PendingAnswer /> : null}

      {lookups.length > 0 ? (
        <div className="border border-ps-ink bg-ps-surface">
          <button
            type="button"
            aria-expanded={showLookups}
            onClick={() => setShowLookups((value) => !value)}
            className={`ps-focus ps-mono flex w-full items-center justify-between px-4 py-3 text-xs uppercase tracking-[0.1em] ${showLookups ? 'border-b border-ps-ink' : ''}`}
          >
            <span className="flex items-center gap-2">
              {running ? <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-ps-accent" /> : null}
              {lookups.length} data lookup{lookups.length === 1 ? '' : 's'} · {running ? 'running' : failed ? `${failed} failed` : 'all returned'}
            </span>
            <span className="flex items-center gap-1">
              {showLookups ? 'Hide' : 'Show'}
              {showLookups ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
            </span>
          </button>
          {showLookups ? (
            <ul>
              {lookups.map((part, index) => (
                <li
                  key={part.id}
                  className={`grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-sm md:grid-cols-[52px_minmax(0,1fr)_minmax(0,1.6fr)_80px] ${
                    index < lookups.length - 1 ? 'border-b border-ps-line' : ''
                  }`}
                >
                  <span className="ps-mono text-xs text-ps-muted">L-{String(index + 1).padStart(2, '0')}</span>
                  <span className="min-w-0">
                    <span className="font-semibold">{part.label}</span>
                    {part.detail ? <span className="ps-mono block truncate text-xs text-ps-muted md:hidden">{part.detail}</span> : null}
                  </span>
                  <span className="ps-mono hidden min-w-0 truncate text-[13px] text-ps-ink-2 md:block" title={part.detail}>
                    {part.detail || 'No settings'}
                  </span>
                  <StatusPill state={part.state} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {charts.map((part) => (
        <AnswerChart key={part.id} chart={part.chart} />
      ))}

      {text ? (
        <article className="border border-ps-ink bg-ps-field p-5 text-[17px] leading-[1.65] text-ps-ink-2 md:p-7">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {text}
          </ReactMarkdown>
          {markets.length && turn.done ? (
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-ps-line pt-3.5">
              <span className="ps-mono mr-1 text-[11px] uppercase tracking-[0.1em] text-ps-muted">Markets</span>
              {markets.map((id) => (
                <Link key={id} to={`/market/${id}`} className="ps-focus border border-ps-line-strong px-2.5 py-1.5 text-[13px] hover:border-ps-ink">
                  {marketName(id)}
                </Link>
              ))}
            </div>
          ) : null}
        </article>
      ) : null}

      {turn.error ? (
        <div role="alert" className="border border-ps-neg bg-ps-field px-5 py-4 text-ps-neg">
          {turn.error}
        </div>
      ) : null}

      {turn.done && text ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void copy()}
            className="ps-focus flex h-10 items-center gap-2 border border-ps-line-strong px-3.5 text-sm hover:border-ps-ink"
          >
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            <StableLabel active={copied} idle="Copy answer" done="Copied" />
          </button>
          {turn.costUsd != null && !turn.error ? (
            <span className="ps-mono text-xs text-ps-muted">
              {lookups.length} lookup{lookups.length === 1 ? '' : 's'} · cost ${turn.costUsd.toFixed(4)}
              {turn.recordedAt ? ' · ask your own question to see it work live' : ''}
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function PendingAnswer() {
  return (
    <div className="border border-ps-ink bg-ps-surface" aria-busy="true">
      <div className="ps-mono flex items-center gap-2.5 border-b border-ps-ink px-4 py-3 text-xs uppercase tracking-[0.1em]">
        <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-ps-accent" />
        Thinking…
      </div>
      {[0, 1, 2].map((index) => (
        <div key={index} aria-hidden="true" className={`flex items-center gap-6 px-4 py-4 ${index < 2 ? 'border-b border-ps-line' : ''}`}>
          <span className="h-2.5 w-8 animate-pulse bg-ps-track" />
          <span className="h-2.5 animate-pulse bg-ps-track" style={{ width: `${40 - index * 8}%` }} />
        </div>
      ))}
    </div>
  )
}

function StatusPill({ state }: { state: ToolPart['state'] }) {
  const style = {
    ok: { label: 'OK', className: 'text-ps-pos', dot: 'bg-ps-pos' },
    error: { label: 'Failed', className: 'text-ps-neg', dot: 'bg-ps-neg' },
    running: { label: 'Running', className: 'text-ps-muted', dot: 'animate-pulse bg-ps-accent' },
  }[state]

  return (
    <span className={`ps-mono flex items-center justify-end gap-1.5 text-[11px] uppercase ${style.className}`}>
      <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 ${style.dot}`} />
      {style.label}
    </span>
  )
}

function RailPanel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="border border-ps-ink bg-ps-surface">
      <div className="ps-mono border-b border-ps-ink px-[18px] py-3 text-[11px] uppercase tracking-[0.12em]">{label}</div>
      {children}
    </section>
  )
}

function QuotaPanel({ remaining, limit, guest, signedInLimit }: { remaining: number; limit: number; guest: boolean; signedInLimit: number }) {
  const segments = Math.min(limit, 20)
  const lit = Math.round((remaining / Math.max(limit, 1)) * segments)

  return (
    <RailPanel label={`${guest ? 'Guest' : 'Your'} quota · today`}>
      <div className="flex flex-col gap-3 p-[18px]">
        <div className="ps-mono text-[40px] leading-none tracking-[-0.03em]">
          {remaining}
          <span className="text-lg text-ps-muted"> / {limit} left</span>
        </div>
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${segments}, minmax(0, 1fr))` }}
          role="meter"
          aria-label="Questions left today"
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={remaining}
        >
          {Array.from({ length: segments }).map((_, index) => (
            <div key={index} className={`h-2.5 ${index < lit ? 'bg-ps-accent' : 'bg-ps-track'}`} />
          ))}
        </div>
        {guest ? (
          <>
            <p className="text-sm text-ps-ink-2">No account needed. Sign in to ask up to {signedInLimit} questions a day.</p>
            <Link to="/login" className="ps-focus flex h-11 items-center justify-center bg-ps-ink text-sm font-semibold text-white ps-sweep-dark">
              Sign in for {signedInLimit} a day
            </Link>
          </>
        ) : null}
        {remaining === 0 ? <p className="text-sm font-medium text-ps-neg">You’ve used today’s questions. They reset at midnight UTC.</p> : null}
      </div>
    </RailPanel>
  )
}
