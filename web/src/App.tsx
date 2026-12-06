import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  Download,
  FolderOpen,
  PenTool,
  FileText,
  Compass,
  Sigma,
  FileOutput,
  Check,
  ChevronDown,
  BookOpen,
  X,
  Terminal,
  Copy,
  Sparkles,
  ArrowRight,
  Clock,
  ShieldCheck,
  Monitor
} from 'lucide-react'
import { HeroAppPreview } from './components/HeroAppPreview'
import { InteractivePlayground } from './components/InteractivePlayground'
import {
  COMPARISON_ROWS,
  GUIDE_ARTICLES,
  CHANGELOG_ITEMS,
  FAQ_ITEMS,
  type GuideArticle
} from './data/content'

type ThemeId = 'dark-studio' | 'light-paper' | 'warm-sepia' | 'oled-black'

const THEMES: Array<{ id: ThemeId; label: string; dot: string }> = [
  { id: 'dark-studio', label: 'Dark Studio', dot: '#17171d' },
  { id: 'light-paper', label: 'Light Paper', dot: '#f7f7f4' },
  { id: 'warm-sepia', label: 'Warm Sepia', dot: '#e8dfd0' },
  { id: 'oled-black', label: 'OLED Black', dot: '#000000' }
]

const NAV_ITEMS = [
  { id: 'features', label: 'Features' },
  { id: 'playground', label: 'Playground' },
  { id: 'compare', label: 'Compare' },
  { id: 'guides', label: 'Guides' },
  { id: 'changelog', label: 'Changelog' },
  { id: 'faq', label: 'FAQ' }
]

const BENTO_FEATURES = [
  {
    icon: FolderOpen,
    tag: 'Zero Database',
    title: 'Real Windows Folders & Untouched PDFs',
    desc: 'Every folder in Notify is a real folder on your drive. Original PDFs stay 100% untouched while atomic .json.gz sidecars auto-reconnect via SHA-256 even if renamed in Explorer.',
    span: 'md:col-span-2'
  },
  {
    icon: PenTool,
    tag: '120fps Ink',
    title: 'Dual-Canvas Ink & Split Eraser',
    desc: '6 pen profiles, multiply highlighter, Hold-to-Shape snapping, Palm Rejection, unlimited color swatches, and true vector partial split-erasing.',
    span: 'md:col-span-1'
  },
  {
    icon: FileText,
    tag: '500-Page PDFs',
    title: 'Range-Streamed PDFs + 17 Paper Templates',
    desc: 'HTTP 206 streaming + 14-page LRU cache keeps 488-page textbooks smooth. Mix PDF slides with Organic Chem Hex, Cornell, Engineering Grid, or Staff paper.',
    span: 'md:col-span-1'
  },
  {
    icon: Compass,
    tag: 'All Pro Tools Free',
    title: 'Magnetic Ruler, 360° Protractor & Laser',
    desc: 'Every precision geometry tool ships free forever: 18pt edge-snapping acrylic ruler, full-circle protractor, 16 vector shapes, and fading Comet/Dot/Halo laser pointer.',
    span: 'md:col-span-2'
  },
  {
    icon: Sigma,
    tag: '100% Offline',
    title: 'KaTeX Math, mhchem, WASM OCR & Voice Notes',
    desc: 'Type LaTeX & chemistry formulas offline, run local tesseract.js handwriting-to-text OCR from Lasso, paste images, and pin WebM voice notes to any page.',
    span: 'md:col-span-2'
  },
  {
    icon: FileOutput,
    tag: 'Export & Focus',
    title: 'Vector PDF Export, Multi-Tab & Pomodoro',
    desc: 'Export annotated PDFs with selectable original text, share editable .notify.zip notebooks, search with Ctrl+F, and study with a built-in Pomodoro timer.',
    span: 'md:col-span-1'
  }
]

export function App() {
  const [theme, setTheme] = useState<ThemeId>('dark-studio')
  const [activeNav, setActiveNav] = useState<string>('features')
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [activeArticle, setActiveArticle] = useState<GuideArticle | null>(null)
  const [showDownloadModal, setShowDownloadModal] = useState<boolean>(false)
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveArticle(null)
        setShowDownloadModal(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd)
    } catch {
      // Fallback for non-HTTPS local preview
    }
    setCopiedCmd(cmd)
    window.setTimeout(() => setCopiedCmd((curr) => (curr === cmd ? null : curr)), 1800)
  }

  return (
    <div className="min-h-screen font-sans antialiased">
      {/* Sticky Frosted Navbar */}
      <header className="sticky top-0 z-40 px-4 pt-3">
        <div className="web-glass mx-auto flex max-w-6xl items-center justify-between rounded-2xl px-4 py-2.5 shadow-lg">
          <a
            href="#top"
            onClick={() => setActiveNav('features')}
            className="flex items-center gap-2.5 no-underline"
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl text-sm font-extrabold shadow-sm"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              N
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Notify
              </div>
              <div className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                Windows Ink Studio
              </div>
            </div>
          </a>

          {/* Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeNav === item.id
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={() => setActiveNav(item.id)}
                  className="relative rounded-full px-3.5 py-1.5 text-xs font-medium no-underline transition-colors"
                  style={{ color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-full"
                      style={{ backgroundColor: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </a>
              )
            })}
          </nav>

          {/* Right: 4-Theme Switcher + Download CTA */}
          <div className="flex items-center gap-2.5">
            <div
              className="hidden sm:flex items-center gap-1 rounded-full p-1"
              style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
              role="group"
              aria-label="Theme switcher"
            >
              {THEMES.map((t) => {
                const selected = theme === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    title={t.label}
                    aria-label={`Switch theme to ${t.label}`}
                    onClick={() => setTheme(t.id)}
                    className="flex h-6 w-6 items-center justify-center rounded-full transition-transform hover:scale-110 cursor-pointer"
                    style={{
                      outline: selected ? '2px solid var(--accent)' : 'none',
                      outlineOffset: '1px'
                    }}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-white/25"
                      style={{ backgroundColor: t.dot }}
                    />
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowDownloadModal(true)}
              className="flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main id="top" className="web-hero-glow">
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-20 sm:pt-24 sm:pb-24 text-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mx-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium mb-6"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>v1.0.0 Now Available for Windows 10 &amp; 11 — 100% Free, Zero Subscription</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.05 }}
            className="mx-auto max-w-4xl text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-[1.08]"
            style={{ color: 'var(--text-primary)' }}
          >
            Studio-grade PDF annotation &amp; digital ink in{' '}
            <span style={{ color: 'var(--accent)' }}>real Windows folders</span>.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="mx-auto mt-5 max-w-2xl text-base sm:text-lg leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            Notify keeps your PDFs untouched on your local drive with zero proprietary database—while unlocking
            120fps handwriting, magnetic ruler &amp; protractor, offline KaTeX math, WASM OCR, and vector PDF export
            completely free.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.15 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3.5"
          >
            <button
              type="button"
              onClick={() => setShowDownloadModal(true)}
              className="flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Download className="h-4 w-4" />
              Download for Windows (.exe)
            </button>

            <a
              href="#playground"
              onClick={() => setActiveNav('playground')}
              className="flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold no-underline transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)'
              }}
            >
              Try Live Ink Playground
              <ArrowRight className="h-4 w-4" />
            </a>
          </motion.div>

          {/* Trust Pillars */}
          <div
            className="mt-8 mb-14 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="flex items-center gap-1.5">
              <Monitor className="h-3.5 w-3.5" /> Windows 10 &amp; 11 (x64)
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" /> 100% Local &amp; Offline
            </span>
            <span className="flex items-center gap-1.5">
              <FolderOpen className="h-3.5 w-3.5" /> Zero Database Lock-In
            </span>
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> Mouse, Trackpad &amp; Stylus Ready
            </span>
          </div>

          <HeroAppPreview />
        </section>

        {/* Bento Features Grid */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-20">
          <div className="mb-12 max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--accent)' }}>
              Built for Deep Study
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Every Pro tool included. Zero paywalls.
            </h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Designed from the ground up for students, researchers, and engineers who own large PDF libraries and want
              instant, paper-like ink without subscriptions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {BENTO_FEATURES.map((feat) => {
              const Icon = feat.icon
              return (
                <motion.div
                  key={feat.title}
                  whileHover={{ y: -3 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  className={`${feat.span} rounded-2xl p-6 flex flex-col justify-between`}
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                        style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                      >
                        {feat.tag}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold tracking-tight mb-2" style={{ color: 'var(--text-primary)' }}>
                      {feat.title}
                    </h3>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {feat.desc}
                    </p>
                  </div>
                </motion.div>
              )
            })}
          </div>
        </section>

        {/* Live Ink & KaTeX Playground */}
        <section id="playground" className="mx-auto max-w-6xl px-4 py-20">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--accent)' }}>
                Interactive Demo
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Test the ink engine &amp; offline KaTeX right here.
              </h2>
              <p className="mt-3 text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Sketch directly on Organic Chem Hex, Cornell, Ruled, or Dot Grid paper with velocity-smoothed{' '}
                <code className="font-mono text-xs">perfect-freehand</code> ink, or edit live chemistry &amp; calculus
                formulas.
              </p>
            </div>
          </div>

          <InteractivePlayground />
        </section>

        {/* Comparison Matrix */}
        <section id="compare" className="mx-auto max-w-6xl px-4 py-20">
          <div className="mb-10 max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--accent)' }}>
              Honest Comparison
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              How Notify compares to paid Windows note apps.
            </h2>
          </div>

          <div
            className="overflow-x-auto rounded-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)'
            }}
          >
            <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}>
                  <th className="py-4 px-5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Capability
                  </th>
                  <th
                    className="py-4 px-5 font-bold"
                    style={{ color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
                  >
                    Notify (v1.0)
                  </th>
                  <th className="py-4 px-5 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Noteastic Free
                  </th>
                  <th className="py-4 px-5 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Noteastic Pro
                  </th>
                  <th className="py-4 px-5 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    OneNote
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.feature}
                    style={{ borderBottom: '1px solid var(--border-subtle)' }}
                  >
                    <td className="py-3.5 px-5 font-medium" style={{ color: 'var(--text-primary)' }}>
                      {row.feature}
                    </td>
                    <td
                      className="py-3.5 px-5 font-semibold"
                      style={{ color: 'var(--text-primary)', backgroundColor: 'var(--accent-soft)' }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                        {row.notify}
                      </span>
                    </td>
                    <td className="py-3.5 px-5" style={{ color: 'var(--text-muted)' }}>
                      {row.noteasticBase}
                    </td>
                    <td className="py-3.5 px-5" style={{ color: 'var(--text-secondary)' }}>
                      {row.noteasticPro}
                    </td>
                    <td className="py-3.5 px-5" style={{ color: 'var(--text-muted)' }}>
                      {row.oneNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Study Guides & Power Tips Hub */}
        <section id="guides" className="mx-auto max-w-6xl px-4 py-20">
          <div className="mb-10 max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--accent)' }}>
              Guides &amp; Workflows
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Master your local-first study studio.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {GUIDE_ARTICLES.map((article) => (
              <motion.button
                key={article.id}
                type="button"
                whileHover={{ y: -3 }}
                onClick={() => setActiveArticle(article)}
                className="group text-left rounded-2xl p-6 transition-colors cursor-pointer flex flex-col justify-between"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {article.category}
                    </span>
                    <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      <Clock className="h-3 w-3" /> {article.readTime}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold tracking-tight mb-2" style={{ color: 'var(--text-primary)' }}>
                    {article.title}
                  </h3>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {article.summary}
                  </p>
                </div>

                <div
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Read full guide</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </motion.button>
            ))}
          </div>
        </section>

        {/* Changelog Timeline */}
        <section id="changelog" className="mx-auto max-w-6xl px-4 py-20">
          <div className="mb-10 max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--accent)' }}>
              Release History
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Engineered in 10 focused phases.
            </h2>
          </div>

          <div className="space-y-4">
            {CHANGELOG_ITEMS.map((item) => (
              <div
                key={item.version}
                className="rounded-2xl p-6"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {item.tag}
                    </span>
                    <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      {item.version}
                    </h3>
                  </div>
                  <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                    {item.date}
                  </span>
                </div>
                <ul className="space-y-1.5 pl-4 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {item.highlights.map((hl) => (
                    <li key={hl} className="list-disc">
                      {hl}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className="mx-auto max-w-4xl px-4 py-20">
          <div className="mb-10 text-center">
            <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--accent)' }}>
              Questions &amp; Answers
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Frequently Asked Questions
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm sm:text-base font-semibold cursor-pointer"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 transition-transform duration-200"
                      style={{
                        color: 'var(--text-muted)',
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)'
                      }}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <div
                          className="px-5 pb-5 text-sm leading-relaxed"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer
        className="mt-10 py-10 px-4"
        style={{ borderTop: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
      >
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-extrabold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              N
            </div>
            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              Notify for Windows
            </span>
            <span style={{ color: 'var(--text-muted)' }}>· Local-First Digital Ink &amp; PDF Studio</span>
          </div>

          <div className="flex flex-wrap items-center gap-5" style={{ color: 'var(--text-muted)' }}>
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={() => setActiveNav(item.id)}
                className="no-underline hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </footer>

      {/* Guide Article Reader Modal */}
      <AnimatePresence>
        {activeArticle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveArticle(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6 sm:p-8 shadow-2xl"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-strong)'
              }}
            >
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {activeArticle.category}
                    </span>
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {activeArticle.readTime}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                    {activeArticle.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  aria-label="Close guide"
                  className="rounded-lg p-1.5 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-5">
                {activeArticle.sections.map((sec) => (
                  <div key={sec.heading}>
                    <h4 className="text-sm sm:text-base font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      {sec.heading}
                    </h4>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {sec.body}
                    </p>
                    {sec.tip && (
                      <div
                        className="mt-2.5 rounded-xl px-3.5 py-2.5 text-xs font-medium"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                          border: '1px solid var(--border-subtle)'
                        }}
                      >
                        Pro Tip: {sec.tip}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Download Windows Build Modal */}
      <AnimatePresence>
        {showDownloadModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowDownloadModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl p-6 shadow-2xl"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-strong)'
              }}
            >
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h3 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    Download Notify v1.0.0 for Windows
                  </h3>
                  <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Built locally in <code className="font-mono">dist/</code> — ready for Windows 10 &amp; 11 (x64).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDownloadModal(false)}
                  aria-label="Close download modal"
                  className="rounded-lg p-1.5 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3 mb-5">
                <div
                  className="flex items-center justify-between rounded-xl p-4"
                  style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      Notify-Setup-1.0.0.exe
                    </div>
                    <div className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      NSIS Installer · 157.7 MB · Registers .notifybook association
                    </div>
                  </div>
                  <span
                    className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    Recommended
                  </span>
                </div>

                <div
                  className="flex items-center justify-between rounded-xl p-4"
                  style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      Notify-1.0.0-Portable.exe
                    </div>
                    <div className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      Standalone Portable · 131.0 MB · Zero installation required
                    </div>
                  </div>
                  <span
                    className="rounded-full px-2.5 py-1 text-[11px] font-medium"
                    style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }}
                  >
                    Portable
                  </span>
                </div>
              </div>

              {/* Developer launch commands */}
              <div
                className="rounded-xl p-4 space-y-2.5"
                style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  <Terminal className="h-3.5 w-3.5" /> Run from workspace
                </div>
                {[
                  { label: 'Desktop App (Dev)', cmd: 'npm run dev' },
                  { label: 'Showcase Website', cmd: 'npm run web:dev' }
                ].map((row) => (
                  <div key={row.cmd} className="flex items-center justify-between gap-2 text-xs">
                    <span style={{ color: 'var(--text-muted)' }}>{row.label}</span>
                    <button
                      type="button"
                      onClick={() => copyCommand(row.cmd)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-1 font-mono text-[11px] cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                    >
                      <span>{row.cmd}</span>
                      {copiedCmd === row.cmd ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3 opacity-70" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
