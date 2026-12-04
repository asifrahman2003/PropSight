/**
 * File: src/pages/TermsOfServicePage.tsx
 * Author: Asifur Rahman
 * Purpose: Terms of service page.
 */

import { DocPage, Note } from '../components/ui/DocPage'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const TERMS = [
  {
    id: 'use',
    title: 'Informational use',
    body: 'PropSight provides market analytics, estimates and educational investment calculations. It is not financial, legal, tax, lending or real estate advice.',
  },
  {
    id: 'data',
    title: 'Data limitations',
    body: 'Housing data can be delayed, revised, incomplete or inconsistent across places. Verify figures against the primary sources before making decisions.',
  },
  {
    id: 'ai',
    title: 'AI answers',
    body: 'The AI analyst answers from PropSight’s data and shows the lookups behind each answer, but it can still make mistakes. Check important figures on the market pages.',
  },
  {
    id: 'risk',
    title: 'Investment risk',
    body: 'Rental returns depend on financing, taxes, insurance, repairs, management, regulation, vacancies, the neighbourhood and the property itself.',
  },
  {
    id: 'warranty',
    title: 'No warranty',
    body: 'PropSight is provided as-is. Forecasts, labels and calculations are directional and may be inaccurate.',
  },
  {
    id: 'sources',
    title: 'Data source terms',
    body: 'Data comes from Zillow Research, the U.S. Census Bureau and Freddie Mac. Their own terms and attribution requirements apply to the underlying data.',
  },
]

export const TermsOfServicePage = () => {
  useDocumentTitle('Terms of service')

  return (
    <DocPage
      eyebrow="Legal · DOC-04"
      title="Terms of service"
      lede="Use PropSight as an analysis aid, not a decision engine."
      updated="Last updated Dec 4, 2026"
      sections={[
        ...TERMS.map((term) => ({ id: term.id, title: term.title, content: <p>{term.body}</p> })),
        {
          id: 'project',
          title: 'Public beta',
          content: (
            <Note>
              PropSight is in public beta. Accounts use simple sessions without email verification or password recovery, and daily
              limits apply to the AI analyst.
            </Note>
          ),
        },
      ]}
    />
  )
}
