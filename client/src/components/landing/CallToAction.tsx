import { ArrowRight, LogIn } from 'lucide-react'
import { Container } from '../ui/Container'
import { LinkButton } from '../ui/Button'

export function CallToAction() {
  return (
    <section className="pb-16 sm:pb-20">
      <Container>
        <div className="relative overflow-hidden rounded-2xl bg-ink-900 px-6 py-12 text-center sm:px-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_80%_at_50%_0%,rgba(42,178,189,0.18),transparent_70%)]"
          />

          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-[1.75rem] leading-tight font-semibold text-white sm:text-[2.125rem]">
              Ready to put your school’s repairs on record?
            </h2>
            <p className="mt-4 text-[1.0625rem] leading-relaxed text-white/70">
              Accounts are created by your school administrator. Sign in with the credentials you
              were given to report a problem, pick up an assigned job, or manage the whole
              maintenance operation.
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <LinkButton to="/signin" variant="onDark" size="lg">
                <LogIn size={17} aria-hidden="true" />
                Sign in to CampusFix
              </LinkButton>
              <LinkButton
                to="/signin"
                size="lg"
                className="border border-white/25 bg-transparent text-white hover:bg-white/10"
              >
                Request access
                <ArrowRight size={17} aria-hidden="true" />
              </LinkButton>
            </div>
          </div>
        </div>
      </Container>
    </section>
  )
}
