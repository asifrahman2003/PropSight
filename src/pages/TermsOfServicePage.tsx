import { SectionHeading } from '../components/shared/SectionHeading'

const terms = [
  {
    title: 'Informational Use',
    body: 'PropSight provides market analytics, estimates, and educational investment calculations for exploration. It does not provide financial, legal, tax, lending, or real estate advice.',
  },
  {
    title: 'Data Limitations',
    body: 'Housing datasets can be delayed, revised, incomplete, or inconsistent across geographies. Users should verify data against primary sources before making decisions.',
  },
  {
    title: 'Investment Risk',
    body: 'Rental returns depend on financing, taxes, insurance, repairs, management quality, regulation, vacancies, neighborhood conditions, and property-specific diligence.',
  },
  {
    title: 'No Warranty',
    body: 'This portfolio-stage application is provided as-is. Forecasts, labels, and calculations are directional and may be inaccurate.',
  },
  {
    title: 'Source Responsibilities',
    body: 'When using external datasets or APIs, users are responsible for following the source provider’s license, attribution, rate limits, and terms.',
  },
  {
    title: 'Demo Software',
    body: 'The current version uses lightweight bearer sessions and local SQLite persistence. Public production use would still require security review, operational monitoring, abuse protection, and account recovery workflows.',
  },
]

export const TermsOfServicePage = () => {
  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Terms"
        title="Use PropSight as an analysis aid, not a decision engine"
        description="These terms clarify the limits of a portfolio-stage real estate intelligence product."
      />

      <section className="grid border-t border-l border-white/10 md:grid-cols-2">
        {terms.map(({ title, body }) => (
          <article key={title} className="border-r border-b border-white/10 bg-black p-5 sm:p-6">
            <h2 className="font-heading text-2xl font-semibold text-white">
              {title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">{body}</p>
          </article>
        ))}
      </section>
    </div>
  )
}
