import { Search } from 'lucide-react'

type MarketSearchProps = {
  query: string
  onQueryChange: (value: string) => void
  placeholder?: string
}

export const MarketSearch = ({
  query,
  onQueryChange,
  placeholder = 'Search city, county, ZIP, or metro',
}: MarketSearchProps) => {
  return (
    <label className="group relative block">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 transition group-focus-within:text-white" />
      <input
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        className="h-12 w-full rounded-[6px] border border-white/15 bg-black pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-white/35"
        placeholder={placeholder}
      />
    </label>
  )
}
