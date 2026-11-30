import { Route, Routes } from 'react-router-dom'
import { LandingPage } from './pages/LandingPage'
import { SignInPage } from './pages/SignInPage'
import { NotFoundPage } from './pages/NotFoundPage'

/**
 * Application routes.
 *
 * Phase 2 covers the public pages. The protected `/app/*` routes (dashboard,
 * repair requests, assets, inventory, ...) are added in Phase 4 once
 * authentication is in place.
 */
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/signin" element={<SignInPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
