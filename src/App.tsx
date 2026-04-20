import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { PageLoader } from './components/shared/PageLoader'
import { WatchlistProvider } from './context/WatchlistContext'

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((module) => ({
    default: module.LandingPage,
  })),
)
const ExploreMarketsPage = lazy(() =>
  import('./pages/ExploreMarketsPage').then((module) => ({
    default: module.ExploreMarketsPage,
  })),
)
const MarketDetailsPage = lazy(() =>
  import('./pages/MarketDetailsPage').then((module) => ({
    default: module.MarketDetailsPage,
  })),
)
const CompareMarketsPage = lazy(() =>
  import('./pages/CompareMarketsPage').then((module) => ({
    default: module.CompareMarketsPage,
  })),
)
const InvestmentCalculatorPage = lazy(() =>
  import('./pages/InvestmentCalculatorPage').then((module) => ({
    default: module.InvestmentCalculatorPage,
  })),
)
const SavedMarketsDashboardPage = lazy(() =>
  import('./pages/SavedMarketsDashboardPage').then((module) => ({
    default: module.SavedMarketsDashboardPage,
  })),
)
const MarketMapPage = lazy(() =>
  import('./pages/MarketMapPage').then((module) => ({
    default: module.MarketMapPage,
  })),
)
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((module) => ({
    default: module.NotFoundPage,
  })),
)

const withSuspense = (element: ReactNode) => (
  <Suspense fallback={<PageLoader />}>{element}</Suspense>
)

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: withSuspense(<LandingPage />),
      },
      {
        path: 'explore',
        element: withSuspense(<ExploreMarketsPage />),
      },
      {
        path: 'market/:id',
        element: withSuspense(<MarketDetailsPage />),
      },
      {
        path: 'compare',
        element: withSuspense(<CompareMarketsPage />),
      },
      {
        path: 'calculator',
        element: withSuspense(<InvestmentCalculatorPage />),
      },
      {
        path: 'map',
        element: withSuspense(<MarketMapPage />),
      },
      {
        path: 'dashboard',
        element: withSuspense(<SavedMarketsDashboardPage />),
      },
      {
        path: '*',
        element: withSuspense(<NotFoundPage />),
      },
    ],
  },
])

function App() {
  return (
    <WatchlistProvider>
      <RouterProvider router={router} />
    </WatchlistProvider>
  )
}

export default App
