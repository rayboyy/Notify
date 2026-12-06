import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  Folder,
  FileText,
  BookOpen,
  PenTool,
  Highlighter,
  Eraser,
  Shapes,
  Ruler,
  Compass,
  Sparkles,
  Search,
  Layers,
  CheckCircle2,
  Sigma
} from 'lucide-react'

type PreviewTab = 'library' | 'ink' | 'precision'

const FOLDERS = [
  { name: 'Organic Chemistry', count: 14, color: '#a78bfa', tint: 'rgba(167,139,250,0.16)' },
  { name: 'Linear Algebra', count: 9, color: '#38bdf8', tint: 'rgba(56,189,248,0.16)' },
  { name: 'Research Papers', count: 23, color: '#34d399', tint: 'rgba(52,211,153,0.16)' }
]

const NOTEBOOKS = [
  { title: 'Lecture 07 — Spectroscopy.pdf', pages: '48p', badge: 'PDF', cover: '#272436', stripe: '#c4a7f7' },
  { title: 'Exam Prep — Mechanisms', pages: '12p', badge: 'BOOK', cover: '#352b22', stripe: '#f59e0b' },
  { title: 'Calculus III Textbook.pdf', pages: '488p', badge: 'PDF', cover: '#1e2c33', stripe: '#38bdf8' }
]

export function HeroAppPreview() {
  const [tab, setTab] = useState<PreviewTab>('library')

  return (
    <div className="relative mx-auto w-full max-w-5xl">
      {/* Mode switcher pill above window */}
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
        {(
          [
            { id: 'library', label: 'Zero-DB Folder Library', icon: Folder },
            { id: 'ink', label: '120fps Ink & PDF Studio', icon: PenTool },
            { id: 'precision', label: 'Ruler, Protractor & KaTeX', icon: Compass }
          ] as const
        ).map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className="relative flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer"
              style={{
                color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                border: active ? '1px solid transparent' : '1px solid var(--border-subtle)',
                background: active ? 'transparent' : 'var(--bg-surface)'
              }}
            >
              {active && (
                <motion.span
                  layoutId="hero-preview-tab"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{item.label}</span>
            </button>
          )
        })}
      </div>

      {/* Windows 11 Frameless Desktop Frame */}
      <div
        className="overflow-hidden rounded-2xl shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: '0 32px 80px -20px rgba(0, 0, 0, 0.55)'
        }}
      >
        {/* Frameless Titlebar */}
        <div
          className="flex h-10 items-center justify-between px-4 select-none"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderBottom: '1px solid var(--border-subtle)'
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-bold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              N
            </div>
            <span className="text-xs font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Notify
            </span>
            <span
              className="hidden sm:inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px]"
              style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-muted)' }}
            >
              C:\Users\Alex\Documents\Notify
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span className="hidden md:inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
              Atomic Sync Ready
            </span>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-zinc-500/40" />
              <span className="h-2.5 w-2.5 rounded-full bg-zinc-500/40" />
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
            </div>
          </div>
        </div>

        {/* Window Body */}
        <div className="relative min-h-[370px] sm:min-h-[410px]" style={{ backgroundColor: 'var(--bg-canvas)' }}>
          <AnimatePresence mode="wait">
            {tab === 'library' && (
              <motion.div
                key="library"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-1 md:grid-cols-[200px_1fr] min-h-[370px] sm:min-h-[410px]"
              >
                {/* Sidebar */}
                <div
                  className="hidden md:flex flex-col justify-between p-4"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRight: '1px solid var(--border-subtle)'
                  }}
                >
                  <div className="space-y-1.5 text-xs">
                    <div
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 font-medium"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <span className="flex items-center gap-2">
                        <Layers className="h-3.5 w-3.5" /> All Files
                      </span>
                      <span className="tabular-nums text-[10px]">46</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-lg px-2.5 py-2" style={{ color: 'var(--text-secondary)' }}>
                      <Sparkles className="h-3.5 w-3.5" /> Starred
                    </div>
                    <div className="flex items-center gap-2 rounded-lg px-2.5 py-2" style={{ color: 'var(--text-secondary)' }}>
                      <FileText className="h-3.5 w-3.5" /> Recent PDFs
                    </div>
                  </div>

                  <div
                    className="rounded-xl p-3 text-[11px]"
                    style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
                  >
                    <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Zero Database
                    </div>
                    <p className="mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      Real Windows folders mirrored live with chokidar.
                    </p>
                  </div>
                </div>

                {/* Main Grid */}
                <div className="p-5 sm:p-6">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Semester Vault
                      </div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        3 folders · 3 active study notebooks
                      </div>
                    </div>
                    <div
                      className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-muted)'
                      }}
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>Search vault...</span>
                      <kbd className="ml-2 rounded px-1.5 py-0.5 font-mono text-[10px]" style={{ backgroundColor: 'var(--bg-hover)' }}>
                        Ctrl+K
                      </kbd>
                    </div>
                  </div>

                  {/* Animated Folder Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-5">
                    {FOLDERS.map((folder) => (
                      <motion.div
                        key={folder.name}
                        whileHover={{ y: -4 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                        className="group relative rounded-xl p-3.5 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)'
                        }}
                      >
                        {/* Folder tab & paper peek */}
                        <div className="relative mb-3 h-14">
                          <div
                            className="absolute left-0 top-0 h-3 w-12 rounded-t-md"
                            style={{ backgroundColor: folder.color, opacity: 0.85 }}
                          />
                          <div
                            className="absolute inset-x-2 top-1.5 h-8 rounded-md bg-white/90 shadow-sm transition-transform duration-200 group-hover:-translate-y-1.5"
                          />
                          <div
                            className="absolute inset-x-0 bottom-0 h-11 rounded-lg border border-white/10"
                            style={{ backgroundColor: folder.tint, borderColor: `${folder.color}55` }}
                          />
                        </div>
                        <div className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {folder.name}
                        </div>
                        <div className="mt-0.5 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {folder.count} items · Real folder
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  {/* Notebook Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    {NOTEBOOKS.map((book) => (
                      <motion.div
                        key={book.title}
                        whileHover={{ y: -3 }}
                        className="flex items-center gap-3 rounded-xl p-3 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)'
                        }}
                      >
                        <div
                          className="relative flex h-12 w-10 shrink-0 items-center justify-center rounded-md overflow-hidden shadow-inner"
                          style={{ backgroundColor: book.cover }}
                        >
                          <div className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: book.stripe }} />
                          <BookOpen className="h-4 w-4 text-white/80" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {book.title}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            <span
                              className="rounded px-1.5 py-0.5 font-mono font-semibold"
                              style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                            >
                              {book.badge}
                            </span>
                            <span>{book.pages}</span>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {tab === 'ink' && (
              <motion.div
                key="ink"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="flex flex-col items-center justify-between p-5 sm:p-6 min-h-[370px] sm:min-h-[410px]"
              >
                {/* Floating Pill Toolbar */}
                <div className="web-glass flex flex-wrap items-center gap-1.5 rounded-full px-3 py-1.5 shadow-lg">
                  {[
                    { icon: PenTool, label: 'Pen', active: true },
                    { icon: Highlighter, label: 'Highlight', active: false },
                    { icon: Eraser, label: 'Split Eraser', active: false },
                    { icon: Shapes, label: '16 Shapes', active: false },
                    { icon: Ruler, label: 'Ruler', active: false }
                  ].map((tool) => {
                    const Icon = tool.icon
                    return (
                      <div
                        key={tool.label}
                        className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
                        style={{
                          backgroundColor: tool.active ? 'var(--accent)' : 'transparent',
                          color: tool.active ? 'var(--accent-fg)' : 'var(--text-secondary)'
                        }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{tool.label}</span>
                      </div>
                    )
                  })}
                  <div className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--border-strong)' }} />
                  {['#f4f4f7', '#c4a7f7', '#38bdf8', '#fb7185', '#facc15'].map((c) => (
                    <span
                      key={c}
                      className="h-4 w-4 rounded-full border border-white/25"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>

                {/* Annotated Paper Sheet */}
                <div
                  className="relative my-5 w-full max-w-2xl rounded-xl p-6 shadow-xl overflow-hidden"
                  style={{
                    backgroundColor: '#1a1b23',
                    border: '1px solid rgba(255,255,255,0.10)',
                    backgroundImage:
                      'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)',
                    backgroundSize: '20px 20px'
                  }}
                >
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-3">
                    <span className="font-mono">Lecture 07 — IR &amp; NMR Spectroscopy.pdf</span>
                    <span className="tabular-nums rounded-full bg-white/10 px-2.5 py-0.5 text-zinc-200">
                      Page 14 / 48
                    </span>
                  </div>
                  <div className="space-y-3 text-left">
                    <div className="inline-block rounded bg-amber-400/25 px-2 py-0.5 text-sm font-semibold text-amber-200">
                      Key Rule: Conjugation lowers carbonyl C=O stretch by ~25–30 cm⁻¹
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      Multiply-blended highlighter keeps PDF textbook text razor sharp underneath, while dual-canvas
                      ink renders live strokes at 120fps with zero re-rasterization.
                    </p>
                    {/* Vector ink callout SVG */}
                    <svg viewBox="0 0 540 90" className="w-full h-20">
                      <path
                        d="M 18 58 Q 95 14 175 46 T 340 38 T 512 24"
                        fill="none"
                        stroke="#c4a7f7"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 30 72 L 220 72"
                        fill="none"
                        stroke="#facc15"
                        strokeOpacity="0.45"
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                      <circle cx="340" cy="38" r="18" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="5 4" />
                      <text x="370" y="42" fill="#38bdf8" fontSize="12" fontFamily="monospace">
                        Hold-to-Shape snap!
                      </text>
                    </svg>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>240Hz Coalesced Stylus Input</span>
                  <span>•</span>
                  <span>Partial Vector Split-Eraser</span>
                  <span>•</span>
                  <span>200-Step Undo History</span>
                </div>
              </motion.div>
            )}

            {tab === 'precision' && (
              <motion.div
                key="precision"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-1 md:grid-cols-2 gap-5 p-6 min-h-[370px] sm:min-h-[410px] items-center"
              >
                {/* Magnetic Ruler & Protractor card */}
                <div
                  className="relative rounded-xl p-5 overflow-hidden"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold mb-3" style={{ color: 'var(--text-primary)' }}>
                    <Compass className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    Magnetic Ruler &amp; 360° Protractor
                  </div>
                  <div className="relative h-44 rounded-lg overflow-hidden flex items-center justify-center" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    {/* Translucent Acrylic Ruler */}
                    <div
                      className="w-64 h-12 -rotate-12 rounded-md border flex items-end justify-between px-3 pb-1.5 shadow-lg"
                      style={{
                        background: 'rgba(196, 167, 247, 0.16)',
                        borderColor: 'rgba(196, 167, 247, 0.55)',
                        backdropFilter: 'blur(8px)'
                      }}
                    >
                      {Array.from({ length: 13 }).map((_, i) => (
                        <span
                          key={i}
                          className="w-px"
                          style={{
                            height: i % 3 === 0 ? '14px' : '8px',
                            backgroundColor: 'var(--accent)'
                          }}
                        />
                      ))}
                    </div>
                    <span
                      className="absolute bottom-3 right-3 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      -12.0° · Snap Active
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Draw within 18pt of the ruler edge or protractor rim and ink snaps automatically to crisp geometry.
                  </p>
                </div>

                {/* Offline KaTeX + OCR card */}
                <div
                  className="rounded-xl p-5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold mb-3" style={{ color: 'var(--text-primary)' }}>
                    <Sigma className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    Offline KaTeX + mhchem &amp; WASM OCR
                  </div>
                  <div
                    className="rounded-lg p-4 font-mono text-xs space-y-2.5"
                    style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
                  >
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      // Rendered 100% offline with bundled math fonts
                    </div>
                    <div className="text-sm font-sans font-semibold tracking-wide" style={{ color: 'var(--text-primary)' }}>
                      Zn(s) + Cu²⁺(aq) → Zn²⁺(aq) + Cu(s)
                    </div>
                    <div className="text-sm font-sans" style={{ color: 'var(--accent)' }}>
                      ∫₀^∞ e^(−x²) dx = √π / 2
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Convert handwritten equations or notes into editable text via local tesseract.js WASM—zero cloud APIs.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
