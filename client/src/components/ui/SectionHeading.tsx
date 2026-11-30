import { Container } from './Container'

/**
 * The repeated "eyebrow + title + description" block above each landing
 * section. Keeping it in one component makes the page rhythm consistent.
 */
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'center',
}: {
  eyebrow: string
  title: string
  description?: string
  align?: 'center' | 'left'
}) {
  const alignment = align === 'center' ? 'mx-auto text-center items-center' : 'items-start'

  return (
    <Container>
      <div className={`flex max-w-2xl flex-col gap-3 ${alignment}`}>
        <span className="text-xs font-semibold tracking-[0.14em] text-teal-600 uppercase">
          {eyebrow}
        </span>
        <h2 className="text-3xl font-semibold text-ink-900 sm:text-[2.25rem] sm:leading-[1.15]">
          {title}
        </h2>
        {description && <p className="text-[1.0625rem] leading-relaxed text-muted">{description}</p>}
      </div>
    </Container>
  )
}
