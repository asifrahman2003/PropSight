import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { RouteError } from './components/shared/RouteError'
import { AppLayout } from './components/layout/AppLayout'
import { PageLoader } from './components/shared/PageLoader'
import { AnimationProvider } from './context/AnimationProvider'
import { AuthProvider } from './context/AuthProvider'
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
const AskPage = lazy(() =>
  import('./pages/AskPage').then((module) => ({
    default: module.AskPage,
  })),
)
const DealFinderPage = lazy(() =>
  import('./pages/DealFinderPage').then((module) => ({
    default: module.DealFinderPage,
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
const DataSourcesPage = lazy(() =>
  import('./pages/DataSourcesPage').then((module) => ({
    default: module.DataSourcesPage,
  })),
)
const MethodologyPage = lazy(() =>
  import('./pages/MethodologyPage').then((module) => ({
    default: module.MethodologyPage,
  })),
)
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage').then((module) => ({
    default: module.PrivacyPolicyPage,
  })),
)
const TermsOfServicePage = lazy(() =>
  import('./pages/TermsOfServicePage').then((module) => ({
    default: module.TermsOfServicePage,
  })),
)
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((module) => ({
    default: module.NotFoundPage,
  })),
)
const LoginPage = lazy(() =>
  import('./pages/AuthPage').then((module) => ({
    default: module.LoginPage,
  })),
)
const RegisterPage = lazy(() =>
  import('./pages/AuthPage').then((module) => ({
    default: module.RegisterPage,
  })),
)

const withSuspense = (element: ReactNode, padded = false) => (
  <Suspense fallback={<PageLoader padded={padded} />}>{element}</Suspense>
)

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      {
        index: true,
        handle: { fullBleed: true },
        element: withSuspense(<LandingPage />, true),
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
        path: 'deals',
        element: withSuspense(<DealFinderPage />),
      },
      {
        path: 'ask',
        element: withSuspense(<AskPage />),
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
        path: 'data-sources',
        element: withSuspense(<DataSourcesPage />),
      },
      {
        path: 'methodology',
        element: withSuspense(<MethodologyPage />),
      },
      {
        path: 'privacy',
        element: withSuspense(<PrivacyPolicyPage />),
      },
      {
        path: 'terms',
        element: withSuspense(<TermsOfServicePage />),
      },
      {
        path: '*',
        element: withSuspense(<NotFoundPage />),
      },
    ],
  },
  // Sign in and register are split-screen pages with their own header.
  {
    path: '/login',
    errorElement: <RouteError />,
    element: withSuspense(<LoginPage />, true),
  },
  {
    path: '/register',
    errorElement: <RouteError />,
    element: withSuspense(<RegisterPage />, true),
  },
])

function App() {
  return (
    <AnimationProvider>
      <AuthProvider>
        <WatchlistProvider>
          <RouterProvider router={router} />
        </WatchlistProvider>
      </AuthProvider>
    </AnimationProvider>
  )
}

export default App
