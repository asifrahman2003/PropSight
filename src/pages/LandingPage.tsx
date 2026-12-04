import { animate, stagger, type JSAnimation } from 'animejs'
import {
  ArrowRight,
  Building2,
  Calculator,
  LineChart,
  Map,
  Search,
  TrendingUp,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MarketCard } from '../components/market/MarketCard'
import { MarketSearch } from '../components/market/MarketSearch'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { useAnimationSettings } from '../context/animation'
import { useWatchlist } from '../context/watchlist'
import { marketsApi } from '../services/marketsApi'
import type { MarketData } from '../types/market'

const featureCards = [
  {
    title: 'Search',
    body: 'Find markets by city, county, ZIP, or metro.',
    to: '/explore',
    icon: Search,
  },
  {
    title: 'Compare',
    body: 'Place two to four markets in the same metric table.',
    to: '/compare',
    icon: TrendingUp,
  },
  {
    title: 'Underwrite',
    body: 'Estimate cash flow, cap rate, GRM, and cash-on-cash.',
    to: '/calculator',
    icon: Calculator,
  },
]

// Only metrics PropSight actually shows.
const trackedMetrics = [
  'Typical Home Value',
  'Typical Rent',
  'Home Value Growth',
  'Rent Growth',
  'Rent-to-Price Ratio',
  'Rent Burden',
  'Rental Vacancy',
  'Property Tax Rate',
  'Days to Pending',
  'Listings With Price Cuts',
  'Cap Rate',
  'Cash-on-Cash Return',
]

export const LandingPage = () => {
  const [query, setQuery] = useState('')
  const [featuredMarkets, setFeaturedMarkets] = useState<MarketData[]>([])
  const [loadingMarkets, setLoadingMarkets] = useState(true)
  const [searchError, setSearchError] = useState<string | null>(null)
  const heroRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { isSaved, toggleSavedMarket } = useWatchlist()
  const animation = useAnimationSettings()

  useEffect(() => {
    const el = heroRef.current
    if (!el) return

    if (animation.reducedMotion) {
      el.querySelectorAll<HTMLElement>('.ha').forEach((node) => {
        node.style.opacity = '1'
        node.style.transform = 'none'
      })
      return
    }

    const animations: JSAnimation[] = []
    const eyebrow = el.querySelector<HTMLElement>('.ha-eyebrow')
    const words = el.querySelectorAll<HTMLElement>('.ha-word')
    const subtitle = el.querySelector<HTMLElement>('.ha-sub')
    const search = el.querySelector<HTMLElement>('.ha-search')
    const badges = el.querySelector<HTMLElement>('.ha-badges')

    if (eyebrow) animations.push(animate(eyebrow, {
      opacity: [0, 1],
      translateY: [10, 0],
      duration: animation.durations.reveal,
      ease: animation.easings.standard,
    }))

    if (words.length) animations.push(animate(words, {
      opacity: [0, 1],
      translateY: [32, 0],
      duration: animation.durations.marker,
      ease: animation.easings.emphasis,
      delay: stagger(animation.stagger.normal, { start: 60 }),
    }))

    if (subtitle) animations.push(animate(subtitle, {
      opacity: [0, 1],
      translateY: [12, 0],
      duration: animation.durations.reveal,
      ease: animation.easings.standard,
      delay: 380,
    }))

    if (search) animations.push(animate(search, {
      opacity: [0, 1],
      translateY: [10, 0],
      duration: animation.durations.reveal,
      ease: animation.easings.standard,
      delay: 530,
    }))

    if (badges) animations.push(animate(badges, {
      opacity: [0, 1],
      translateY: [8, 0],
      duration: animation.durations.reveal,
      ease: animation.easings.soft,
      delay: 650,
    }))

    return () => {
      animations.forEach((runningAnimation) => runningAnimation.revert())
    }
  }, [animation])

  useEffect(() => {
    let cancelled = false

    marketsApi
      .listMarkets()
      .then(({ markets }) => {
        if (!cancelled) setFeaturedMarkets(markets.slice(0, 3))
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setSearchError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load featured markets.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMarkets(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const runSearch = async () => {
    setSearchError(null)
    try {
      const { markets } = await marketsApi.listMarkets(query)
      if (markets.length === 1) {
        navigate(`/market/${markets[0].id}`)
        return
      }
      navigate(`/explore${query ? `?q=${encodeURIComponent(query)}` : ''}`)
    } catch (requestError) {
      setSearchError(
        requestError instanceof Error ? requestError.message : 'Unable to search markets.',
      )
    }
  }

  return (
    <div className="pb-8">
      {/* Hero */}
      <section className="relative border-b border-white/10 pb-10 pt-10 sm:min-h-[calc(100vh-128px)] sm:pt-16 md:pt-24">
        <div ref={heroRef} className="max-w-3xl">
          {/* Eyebrow */}
          <p className="ha ha-eyebrow opacity-0 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-600">
            U.S. Real Estate Analytics
          </p>

          {/* Headline — each word animates individually */}
          <h1 className="mt-4 max-w-full font-heading text-[clamp(2.8rem,13.5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-6xl md:text-8xl">
            {['Housing', 'Market'].map((word, i) => (
              <span key={word} className="ha ha-word block opacity-0 sm:inline-block">
                {word}
                {i === 0 ? <span className="hidden sm:inline">&nbsp;</span> : null}
              </span>
            ))}
            <br />
            <span className="ha ha-word inline-block opacity-0 text-zinc-500">
              Intelligence.
            </span>
          </h1>

          {/* Subtitle */}
          <p className="ha ha-sub mt-5 max-w-lg text-base leading-relaxed text-zinc-500 opacity-0 sm:mt-6 md:text-lg">
            Compare cities, track rent and price trends, and evaluate rental
            returns — all in one workspace.
          </p>

          {/* Search */}
          <div className="ha ha-search mt-7 flex max-w-2xl flex-col gap-3 opacity-0 sm:mt-8 sm:flex-row">
            <div className="flex-1 border border-white/10 bg-zinc-950">
              <MarketSearch
                query={query}
                onQueryChange={setQuery}
                placeholder="City, county, ZIP, or metro…"
              />
            </div>
            <button
              type="button"
              onClick={runSearch}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 bg-white px-6 text-sm font-semibold text-black transition hover:bg-zinc-200"
            >
              Explore Markets
              <Search className="h-4 w-4" />
            </button>
          </div>

          {searchError ? (
            <div className="mt-4 max-w-2xl">
              <ErrorState message={searchError} onRetry={runSearch} />
            </div>
          ) : null}

          {/* Stat line */}
          <div className="ha ha-badges mt-7 grid gap-2 text-sm text-zinc-600 opacity-0 sm:mt-8 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6">
            <span className="inline-flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5" />
              City, ZIP &amp; metro search
            </span>
            <span className="hidden h-3 w-px bg-white/10 sm:block" />
            <span className="inline-flex items-center gap-2">
              <LineChart className="h-3.5 w-3.5" />
              Rent vs home value trends
            </span>
            <span className="hidden h-3 w-px bg-white/10 sm:block" />
            <span className="inline-flex items-center gap-2">
              <Map className="h-3.5 w-3.5" />
              Interactive market map
            </span>
          </div>
        </div>

        {loadingMarkets ? (
          <div className="mt-14">
            <LoadingState label="Loading featured markets..." />
          </div>
        ) : (
          <div className="mt-10 grid border-t border-l border-white/10 sm:mt-14 md:grid-cols-3">
            {featuredMarkets.map((market) => (
              <div key={market.id} className="border-r border-b border-white/10 p-2.5 sm:p-4">
                <MarketCard
                  market={market}
                  saved={isSaved(market.id)}
                  onToggleSaved={toggleSavedMarket}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Market Intelligence */}
      <section className="space-y-6 border-b border-white/10 py-10 sm:py-14">
        <SectionHeading
          eyebrow="Market Intelligence"
          title="From city search to investment signal in one flow."
          description="Search a market, inspect trend movement, compare yield signals, and run property-level assumptions without leaving the workspace."
        />

        <div className="grid border-t border-l border-white/10 md:grid-cols-3">
          {featureCards.map(({ title, body, to, icon: Icon }) => (
            <Link
              key={title}
              to={to}
              className="group border-r border-b border-white/10 p-5 transition hover:bg-white/3 sm:p-6"
            >
              <p className="font-heading text-xl font-semibold text-white">{title}</p>
              <p className="mt-3 text-sm leading-relaxed text-zinc-500">{body}</p>
              <span className="mt-6 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-zinc-400 transition group-hover:border-white/25 group-hover:text-white sm:mt-8">
                <Icon className="h-4 w-4" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* What we track */}
      <section className="border-b border-white/10 py-10 sm:py-14">
        <SectionHeading
          eyebrow="Data Coverage"
          title="Every metric you need to evaluate a market."
          description="Each market profile includes the key signals that drive buy, hold, and rent decisions."
        />

        <div className="mt-6 flex flex-wrap gap-2">
          {trackedMetrics.map((metric) => (
            <span
              key={metric}
              className="rounded-md border border-white/10 bg-white/3 px-3 py-1.5 text-sm text-zinc-300"
            >
              {metric}
            </span>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="py-10 sm:py-14">
        <div className="grid border border-white/10 p-5 sm:p-8 md:grid-cols-[1fr_auto] md:items-center md:gap-8">
          <div>
            <p className="font-heading text-2xl font-semibold text-white md:text-3xl">
              Ready to find your next market?
            </p>
            <p className="mt-2 text-sm text-zinc-500">
              Browse all available markets or jump straight into the map view.
            </p>
          </div>
          <div className="mt-6 grid gap-3 sm:flex sm:flex-wrap md:mt-0">
            <Link
              to="/explore"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200"
            >
              Browse Markets
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/map"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-white/15 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/5"
            >
              <Map className="h-4 w-4" />
              Open Map
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
