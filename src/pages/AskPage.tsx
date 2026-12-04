import { Check, CircleAlert, LoaderCircle, Send, Sparkles, Square } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import { Link } from 'react-router-dom'
import remarkGfm from 'remark-gfm'
import { SectionHeading } from '../components/shared/SectionHeading'
import recordedExamples from '../data/analystExamples.json'
import { agentApi, type AgentEvent, type AgentStatus, type ChatTurn } from '../services/agentApi'
import { ApiError } from '../services/apiClient'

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

type Turn =
  | { role: 'user'; text: string }
  | {
      role: 'assistant'
      parts: Array<ToolPart | TextPart>
      error?: string
      costUsd?: number
      done: boolean
      /** Set for a saved example answer: the day it was recorded. */
      recordedAt?: string
    }

/** Real answers saved by `npm run record:examples` (backend/record_examples.py). */
type RecordedExample = {
  question: string
  costUsd: number
  parts: Array<
    | TextPart
    | {
        kind: 'tool'
        id: string
        name: string
        label: string
        input: Record<string, unknown>
        ok: boolean
        result?: string | null
      }
  >
}

const RECORDED = recordedExamples as unknown as {
  recordedAt: string | null
  examples: RecordedExample[]
}

const STORAGE_KEY = 'propsight.ask.conversation'

const SUGGESTIONS = [
  'Which 5 cities cash-flow best right now with 25% down?',
  'Compare Austin, Dallas, and San Antonio for a rental investor.',
  "What's the 3-month forecast for Phoenix, and how accurate has it been?",
  'Where in Florida are renters most cost-burdened?',
]

const loadConversation = (): Turn[] => {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    // A reload mid-answer leaves an unfinished turn; mark it finished.
    return saved
      ? (JSON.parse(saved) as Turn[]).map((turn) =>
          turn.role === 'assistant' && !turn.done
            ? { ...turn, done: true, error: turn.error ?? 'This answer was interrupted.' }
            : turn,
        )
      : []
  } catch {
    return []
  }
}

/** A short description of a tool call's main argument, for its chip. */
const describeInput = (input: Record<string, unknown>) =>
  Object.entries(input)
    .filter(([, value]) => value !== null && value !== '' && typeof value !== 'object')
    // Up to four settings, so options like sort order are visible.
    .slice(0, 4)
    .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${String(value)}`)
    .join(', ')

const exampleFor = (question: string) =>
  RECORDED.recordedAt ? RECORDED.examples.find((example) => example.question === question) : undefined

const formatDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

const assistantText = (turn: Turn) =>
  turn.role === 'assistant'
    ? turn.parts
        .filter((part): part is TextPart => part.kind === 'text')
        .map((part) => part.text)
        .join('')
    : turn.text

const markdownComponents: Components = {
  a: ({ href, children }) =>
    href?.startsWith('/') ? (
      <Link to={href} className="text-white underline underline-offset-2 hover:text-zinc-300">
        {children}
      </Link>
    ) : (
      <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-2">
        {children}
      </a>
    ),
  p: ({ children }) => <p className="mb-3 leading-relaxed last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-3 list-disc space-y-1.5 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1.5 pl-5">{children}</ol>,
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  h3: ({ children }) => <h3 className="mb-2 mt-4 font-heading text-base font-semibold text-white">{children}</h3>,
  table: ({ children }) => (
    <div className="thin-scrollbar mb-3 max-w-full overflow-x-auto">
      <table className="min-w-full border border-white/10 text-left text-xs sm:text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-white/10 bg-white/[0.03] px-3 py-2 font-semibold text-zinc-300">{children}</th>
  ),
  td: ({ children }) => <td className="border-b border-white/5 px-3 py-2 font-mono text-zinc-300">{children}</td>,
  code: ({ children }) => <code className="rounded bg-white/10 px-1 py-0.5 text-xs">{children}</code>,
}

export const AskPage = () => {
  const [status, setStatus] = useState<AgentStatus | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [turns, setTurns] = useState<Turn[]>(loadConversation)
  const [input, setInput] = useState('')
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
      .catch((error: unknown) =>
        setStatusError(error instanceof Error ? error.message : 'Could not reach PropSight.'),
      )
  }, [])

  useEffect(() => {
    refreshStatus()
  }, [refreshStatus])

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(turns))
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [turns])

  useEffect(() => () => abortRef.current?.abort(), [])

  // Apply a change to the answer being streamed (always the last turn).
  const updateAnswer = (change: (turn: Extract<Turn, { role: 'assistant' }>) => Partial<Turn>) =>
    setTurns((current) => {
      const last = current[current.length - 1]

      if (!last || last.role !== 'assistant') return current

      return [...current.slice(0, -1), { ...last, ...change(last) } as Turn]
    })

  const handleEvent = (event: AgentEvent) => {
    switch (event.type) {
      case 'text':
        updateAnswer((turn) => {
          const parts = [...turn.parts]
          const last = parts[parts.length - 1]

          if (last?.kind === 'text') {
            parts[parts.length - 1] = { ...last, text: last.text + event.text }
          } else {
            parts.push({ kind: 'text', text: event.text })
          }

          return { parts }
        })
        break
      case 'tool':
        updateAnswer((turn) => ({
          parts: [
            ...turn.parts,
            {
              kind: 'tool',
              id: event.id,
              label: event.label,
              detail: describeInput(event.input),
              state: 'running',
              name: event.name,
              input: event.input,
            },
          ],
        }))
        break
      case 'tool_done':
        updateAnswer((turn) => ({
          parts: turn.parts.map((part) =>
            part.kind === 'tool' && part.id === event.id
              ? { ...part, state: event.ok ? 'ok' : 'error', result: event.result }
              : part,
          ),
        }))
        break
      case 'error':
        updateAnswer(() => ({ error: event.message }))
        break
      case 'done':
        updateAnswer(() => ({ done: true, costUsd: event.costUsd }))
        break
    }
  }

  const ask = async (question: string) => {
    const text = question.trim()

    if (!text || busy) return

    const history: ChatTurn[] = [
      ...turns
        .filter((turn) => turn.role === 'user' || (turn.done && !turn.error))
        .map((turn): ChatTurn =>
          turn.role === 'user'
            ? { role: 'user', content: turn.text }
            : {
                role: 'assistant',
                content: assistantText(turn),
                // Which data lookups produced this answer, so a follow-up
                // ("where did these numbers come from?") is answered truthfully.
                lookups: turn.parts
                  .filter((part): part is ToolPart => part.kind === 'tool' && part.state === 'ok' && Boolean(part.name))
                  .map((part) => ({ name: part.name as string, input: part.input ?? {}, result: part.result })),
              },
        )
        .filter((turn) => turn.content.trim()),
      { role: 'user', content: text },
    ]

    setTurns((current) => [
      ...current,
      { role: 'user', text },
      { role: 'assistant', parts: [], done: false },
    ])
    setInput('')
    setBusy(true)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      await agentApi.chat(history, handleEvent, controller.signal)
    } catch (error) {
      const message =
        controller.signal.aborted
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
        recordedAt: RECORDED.recordedAt ?? undefined,
        parts: example.parts.map((part) =>
          part.kind === 'text'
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

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void ask(input)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void ask(input)
    }
  }

  const remaining =
    status?.usedToday != null ? Math.max(0, status.dailyLimit - status.usedToday) : null
  const canAsk = Boolean(
    status?.available && (status.signedIn || status.guest) && remaining !== 0,
  )
  // Say why the box is disabled, rather than always asking to sign in.
  const placeholder = canAsk
    ? 'Ask about prices, rents, deals, forecasts...'
    : !status
      ? 'Loading...'
      : !status.available
        ? 'The AI analyst is not available on this server'
        : status.guest
          ? `You've used today's guest questions; sign in for ${status.signedInDailyLimit} a day`
          : !status.signedIn
            ? 'Sign in to ask a question'
            : "You've used today's questions; they reset at midnight UTC"

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <SectionHeading
        eyebrow="AI Analyst"
        title="Ask PropSight"
        description="Questions about U.S. housing markets, answered from PropSight's own data. Every figure comes from a data lookup you can see, with its source."
      />

      {statusError ? (
        <Notice tone="error">{statusError}</Notice>
      ) : status && !status.available ? (
        <Notice tone="info">
          The AI analyst isn't set up on this server yet. The rest of PropSight works as usual.
        </Notice>
      ) : status?.guest ? (
        <Notice tone="info">
          {remaining === 0 ? (
            <>You've used today's {status.dailyLimit} guest questions. </>
          ) : (
            <>
              No account needed: try {status.dailyLimit} questions a day as a guest.{' '}
            </>
          )}
          <Link to="/login" className="font-semibold text-white underline underline-offset-2">
            Sign in
          </Link>{' '}
          for {status.signedInDailyLimit} a day.
        </Notice>
      ) : status && !status.signedIn ? (
        <Notice tone="info">
          <Link to="/login" className="font-semibold text-white underline underline-offset-2">
            Sign in
          </Link>{' '}
          to ask questions. Each account gets {status.signedInDailyLimit} questions a day.
        </Notice>
      ) : null}

      {turns.length === 0 ? (
        <section className="grid gap-2 sm:grid-cols-2">
          {SUGGESTIONS.map((suggestion) => {
            const example = exampleFor(suggestion)

            return (
              <button
                key={suggestion}
                type="button"
                disabled={!example && !canAsk}
                onClick={() => (example ? showExample(example) : void ask(suggestion))}
                className="rounded-[8px] border border-white/10 bg-black p-4 text-left text-sm text-zinc-300 transition hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {suggestion}
                {example ? (
                  <span className="mt-2 block text-[11px] text-zinc-600">
                    Saved answer · no question used
                  </span>
                ) : null}
              </button>
            )
          })}
        </section>
      ) : (
        <section className="space-y-5">
          {turns.map((turn, index) =>
            turn.role === 'user' ? (
              <div key={index} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-[8px] bg-white px-4 py-3 text-sm text-black">
                  {turn.text}
                </p>
              </div>
            ) : (
              <AssistantTurn key={index} turn={turn} />
            ),
          )}
          <div ref={endRef} />
        </section>
      )}

      <form onSubmit={submit} className="sticky bottom-4 border border-white/15 bg-black/95 p-3 backdrop-blur">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            disabled={!canAsk}
            rows={2}
            maxLength={2000}
            placeholder={placeholder}
            aria-label="Your question"
            className="min-h-11 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none disabled:cursor-not-allowed"
          />
          {busy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex h-10 items-center gap-2 rounded-[6px] border border-white/20 px-3 text-sm text-zinc-200 hover:border-white/40"
            >
              <Square className="h-3.5 w-3.5" /> Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canAsk || !input.trim()}
              className="inline-flex h-10 items-center gap-2 rounded-[6px] bg-white px-4 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" /> Ask
            </button>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] text-zinc-600">
          <span>
            {status?.model ? `${status.model} · ` : ''}
            {remaining != null
              ? `${remaining} of ${status?.dailyLimit} ${status?.guest ? 'guest ' : ''}questions left today · `
              : ''}
            Not financial advice
          </span>
          {turns.length > 0 && !busy ? (
            <button
              type="button"
              onClick={() => setTurns([])}
              className="underline underline-offset-2 hover:text-zinc-300"
            >
              New conversation
            </button>
          ) : null}
        </div>
      </form>
    </div>
  )
}

const Notice = ({ tone, children }: { tone: 'info' | 'error'; children: React.ReactNode }) => (
  <p
    className={[
      'rounded-[8px] border px-4 py-3 text-sm leading-relaxed',
      tone === 'error' ? 'border-red-500/30 text-red-200/90' : 'border-white/10 text-zinc-400',
    ].join(' ')}
  >
    {children}
  </p>
)

const AssistantTurn = ({ turn }: { turn: Extract<Turn, { role: 'assistant' }> }) => {
  const lookups = turn.parts.filter((part) => part.kind === 'tool').length
  const thinking = !turn.done && turn.parts.length === 0

  return (
    <article className="border border-white/10 bg-black p-4 text-sm text-zinc-300 sm:p-5">
      <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-600">
        <Sparkles className="h-3.5 w-3.5" /> PropSight analyst
      </p>

      {thinking ? (
        <p className="flex items-center gap-2 text-zinc-500">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Thinking...
        </p>
      ) : null}

      {turn.parts.map((part, index) =>
        part.kind === 'tool' ? (
          <p
            key={part.id}
            className="mb-2 inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-400 [&+div]:mt-2"
          >
            {part.state === 'running' ? (
              <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : part.state === 'ok' ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : (
              <CircleAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            )}
            <span className="truncate">
              {part.label}
              {part.detail ? <span className="text-zinc-600"> · {part.detail}</span> : null}
            </span>
          </p>
        ) : (
          <div key={index} className="mt-2">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {part.text}
            </ReactMarkdown>
          </div>
        ),
      )}

      {turn.error ? <p className="mt-3 text-sm text-amber-300/90">{turn.error}</p> : null}

      {turn.done && !turn.error && turn.costUsd != null ? (
        <p className="mt-4 border-t border-white/5 pt-2 text-[11px] text-zinc-600">
          {turn.recordedAt
            ? `Saved answer, recorded ${formatDay(turn.recordedAt)} · `
            : ''}
          {lookups} data lookup{lookups === 1 ? '' : 's'} · cost ${turn.costUsd.toFixed(4)}
          {turn.recordedAt ? ' · ask your own question below to see it work live' : ''}
        </p>
      ) : null}
    </article>
  )
}
