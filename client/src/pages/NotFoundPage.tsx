import { LinkButton } from '../components/ui/Button'

export function NotFoundPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 text-center">
      <div className="max-w-md">
        <span className="font-mono text-sm font-medium text-teal-600">404</span>
        <h1 className="mt-2 text-3xl font-semibold text-ink-900">Page not found</h1>
        <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted">
          The page you are looking for does not exist, or you may not have permission to view it.
        </p>
        <div className="mt-7 flex justify-center gap-3">
          <LinkButton to="/">Back to home</LinkButton>
          <LinkButton to="/signin" variant="secondary">
            Sign in
          </LinkButton>
        </div>
      </div>
    </main>
  )
}
