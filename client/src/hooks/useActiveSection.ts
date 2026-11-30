import { useEffect, useState } from 'react'

/**
 * Tells you which section is currently in the middle of the screen, so the
 * navigation bar can highlight the matching link while you scroll.
 *
 * The top/bottom margins shrink the "watch area" to a band across the middle
 * of the viewport — without that, two sections count as visible at once and
 * the highlight flickers.
 */
export function useActiveSection(sectionIds: string[]) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const key = sectionIds.join(',')

  useEffect(() => {
    const ids = key.split(',')

    const observer = new IntersectionObserver(
      (entries) => {
        const inView = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]

        if (inView) setActiveId(inView.target.id)
      },
      { rootMargin: '-45% 0px -45% 0px' },
    )

    for (const id of ids) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }

    return () => observer.disconnect()
  }, [key])

  return activeId
}
