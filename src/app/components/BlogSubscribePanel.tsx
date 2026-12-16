import { useEffect, useRef, useState } from "react"
import { NewsletterSignup } from "./NewsletterSignup"
import { starryBackgroundUrl } from "../utils/image"

// Scrolls to the sign-up form at the bottom of the blog.
export function scrollToSubscribe() {
  document.getElementById("subscribe")?.scrollIntoView({ behavior: "smooth", block: "center" })
}

export function BlogSubscribePanel() {
  // The large starry background loads only once the panel is about to come into view.
  const ref = useRef<HTMLElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect() } }, { rootMargin: "600px 0px" })
    io.observe(node)
    return () => io.disconnect()
  }, [])

  return (
    <aside ref={ref} id="subscribe" className="group relative min-h-[35vh] w-full overflow-hidden bg-accent">
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-transform duration-700 group-hover:scale-105"
        style={{
          backgroundImage: near ? `url(${starryBackgroundUrl()})` : undefined,
          mixBlendMode: "luminosity",
          opacity: 0.6,
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex min-h-[35vh] items-center justify-center px-8 md:px-16">
        <div className="max-w-2xl space-y-4 text-center">
          <div
            role="heading"
            aria-level={2}
            className="font-mono text-[28px] font-medium text-[#F3F3F3] md:text-[36px]"
          >
            Subscribe to ALANA&apos;s Blog
          </div>
          <p className="text-base leading-relaxed text-[#F3F3F3]/90 md:text-lg">
            Receive new stories, project updates, and perspectives from The
            ALANA Project community.
          </p>

          <NewsletterSignup />
        </div>
      </div>
    </aside>
  )
}
