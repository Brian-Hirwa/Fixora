import { Navbar } from '../components/landing/Navbar'
import { Hero } from '../components/landing/Hero'
import { Features } from '../components/landing/Features'
import { HowItWorks } from '../components/landing/HowItWorks'
import { Roles } from '../components/landing/Roles'
import { WhyItMatters } from '../components/landing/WhyItMatters'
import { CallToAction } from '../components/landing/CallToAction'
import { Footer } from '../components/landing/Footer'

/**
 * The public landing page. It only composes sections — each section owns its
 * own markup and content, which keeps this file readable.
 */
export function LandingPage() {
  return (
    <div className="min-h-dvh">
      {/* Keyboard users can jump straight past the navigation. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-60 focus:rounded-lg focus:bg-ink-900 focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>

      <Navbar />

      <main id="main">
        <Hero />
        <Features />
        <HowItWorks />
        <Roles />
        <WhyItMatters />
        <CallToAction />
      </main>

      <Footer />
    </div>
  )
}
