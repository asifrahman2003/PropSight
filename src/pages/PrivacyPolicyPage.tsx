/**
 * File: src/pages/PrivacyPolicyPage.tsx
 * Author: Asifur Rahman
 * Purpose: Privacy policy page.
 */

import { Link } from 'react-router-dom'
import { DocPage, Note } from '../components/ui/DocPage'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export const PrivacyPolicyPage = () => {
  useDocumentTitle('Privacy policy')

  return (
    <DocPage
      eyebrow="Legal · DOC-03"
      title="Privacy policy"
      lede="PropSight works with public market data. It keeps as little about you as it can."
      updated="Last updated Dec 4, 2026"
      sections={[
        {
          id: 'accounts',
          title: 'If you create an account',
          content: (
            <>
              <p>PropSight stores your name, email address, a hash of your password, a hash of each sign-in session, and the IDs of markets you save. It never stores your password or session token in readable form.</p>
              <p>Your browser keeps the session token so you stay signed in; the server checks it before showing or changing your saved markets.</p>
            </>
          ),
        },
        {
          id: 'browser',
          title: 'Kept only in your browser',
          content: (
            <ul>
              <li>Saved markets while you are signed out.</li>
              <li>Calculator scenarios you save.</li>
              <li>Your current AI analyst conversation, until you close the tab.</li>
            </ul>
          ),
        },
        {
          id: 'analyst',
          title: 'AI analyst',
          content: (
            <>
              <p>
                Questions you ask <Link to="/ask">Ask PropSight</Link> are sent to Anthropic’s Claude API to produce the answer. Don’t
                include personal or sensitive information in a question.
              </p>
              <p>
                To enforce daily limits, PropSight counts questions per account, or for guests per day by a hash of the IP address
                combined with the date. The IP address itself is not stored, and the hash changes daily. Token usage and cost are recorded
                as daily totals.
              </p>
            </>
          ),
        },
        {
          id: 'not-collected',
          title: 'What PropSight doesn’t collect',
          content: (
            <p>No payment details, uploaded documents, property records or financial profiles. No advertising trackers and no tracking cookies.</p>
          ),
        },
        {
          id: 'hosting',
          title: 'Hosting',
          content: (
            <>
              <p>
                The site is served by Vercel, the API by Render, and the database by Neon (Postgres). These providers process requests to
                run the service.
              </p>
              <p>
                PropSight uses Vercel Web Analytics to count page views. It uses no cookies and doesn’t identify you: it records the page
                visited, the referring site, country, browser and device type.
              </p>
            </>
          ),
        },
        {
          id: 'limits',
          title: 'Current limits',
          content: (
            <Note>
              PropSight is in public beta and doesn’t yet offer email verification, password recovery or self-service account
              deletion. To have an account removed, open an issue on the{' '}
              <a href="https://github.com/asifrahman2003/PropSight" target="_blank" rel="noreferrer">
                GitHub repository
              </a>
              .
            </Note>
          ),
        },
      ]}
    />
  )
}
