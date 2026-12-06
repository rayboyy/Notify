export interface GuideArticle {
  id: string
  category: 'Workflow' | 'Power Tips' | 'Hardware' | 'Architecture'
  readTime: string
  title: string
  summary: string
  sections: Array<{ heading: string; body: string; tip?: string }>
}

export const COMPARISON_ROWS: Array<{
  feature: string
  notify: string
  noteasticBase: string
  noteasticPro: string
  oneNote: string
}> = [
  {
    feature: 'Price',
    notify: '100% Free Forever',
    noteasticBase: 'Free (Limited)',
    noteasticPro: '$25 / year',
    oneNote: 'Free / Microsoft 365'
  },
  {
    feature: 'Real Windows Folders (Zero Database)',
    notify: 'Native real folders + untouched PDFs',
    noteasticBase: 'Proprietary local DB',
    noteasticPro: 'Proprietary local DB',
    oneNote: 'Cloud-coupled notebooks'
  },
  {
    feature: 'Magnetic Edge-Snapping Ruler & 360° Protractor',
    notify: 'Included Free',
    noteasticBase: 'Locked (Pro)',
    noteasticPro: 'Included',
    oneNote: 'Ruler only'
  },
  {
    feature: 'Fading Laser Pointer (Comet / Dot / Halo)',
    notify: 'Included Free',
    noteasticBase: 'Locked (Pro)',
    noteasticPro: 'Included',
    oneNote: 'No'
  },
  {
    feature: '4-Corner Text Boxes + Local Windows Fonts',
    notify: 'Included Free',
    noteasticBase: 'Locked (Pro)',
    noteasticPro: 'Included',
    oneNote: 'Basic text'
  },
  {
    feature: 'Offline Handwriting-to-Text OCR',
    notify: '100% Offline WASM (Free)',
    noteasticBase: 'Locked (Pro)',
    noteasticPro: 'Included',
    oneNote: 'Limited'
  },
  {
    feature: 'LaTeX Math & Chemistry (KaTeX + mhchem)',
    notify: 'Built-in Offline',
    noteasticBase: 'No',
    noteasticPro: 'No',
    oneNote: 'Basic equation'
  },
  {
    feature: 'Pinned Color Buttons on Toolbar',
    notify: 'Unlimited + Eyedropper',
    noteasticBase: 'Max 3 colors',
    noteasticPro: 'Max 10 colors',
    oneNote: 'Fixed presets'
  },
  {
    feature: 'Paper Templates (Cornell, Hex Chem, Split, Iso)',
    notify: '17 Vector Templates Free',
    noteasticBase: 'Basic grids',
    noteasticPro: 'Expanded grids',
    oneNote: '4 basic lines'
  },
  {
    feature: 'Vector Annotated PDF Export (Selectable Text)',
    notify: 'Custom ranges + selectable text',
    noteasticBase: 'Standard PDF',
    noteasticPro: 'Standard PDF',
    oneNote: 'Page-cutoff issues'
  },
  {
    feature: 'Voice Notes, Multi-Tab, Pomodoro & Smart Dark PDF',
    notify: 'All Built-in',
    noteasticBase: 'No',
    noteasticPro: 'No',
    oneNote: 'Audio only'
  }
]

export const GUIDE_ARTICLES: GuideArticle[] = [
  {
    id: 'power-features',
    category: 'Power Tips',
    readTime: '4 min read',
    title: '6 Hidden Power Features in Notify That Double Your Study Speed',
    summary:
      'Master second-tap tool flyouts, per-element-type lasso recoloring, selective erasing, cross-page transfers, and magnetic ruler snapping.',
    sections: [
      {
        heading: '1. Second-Tap & Double-Press Tool Flyouts',
        body: 'Press P, H, E, S, or A once to activate Pen, Highlighter, Eraser, Shapes, or Lasso. Tap the active tool icon (or press the same key) a second time to pop open its configuration flyout without hunting for menus.',
        tip: 'Press E twice to toggle Selective Eraser filters mid-lecture.'
      },
      {
        heading: '2. Per-Element-Type Global Stroke Recoloring',
        body: 'When you lasso a dense diagram containing black pen ink, yellow highlights, and blue vector arrows, Notify detects each type separately. Click Pen, HL, or Shape on the floating Lasso bar to recolor only one layer without disturbing the rest.'
      },
      {
        heading: '3. True Vector Partial Split-Eraser & Selective Filters',
        body: 'Switch between Whole-Stroke, Highlighter-Only, and Partial Split erasing. Partial Split cleanly divides vector ink into independent sub-strokes with zero raster blur—and you can uncheck Pen or Shapes so you only wipe highlights.'
      },
      {
        heading: '4. Magnetic Ruler & 180°/360° Protractor Snapping',
        body: 'Press R for the translucent acrylic Ruler or G for the Protractor. Whenever you sketch with a pen, highlighter, or line within 18pt of the ruler edge or protractor rim, Notify magnetically projects your ink onto razor-sharp geometry.'
      },
      {
        heading: '5. Clickable Page Jump Pill & Jump-to-Top',
        body: 'Working inside a 488-page textbook? Click the bottom-right page pill (e.g. 42 / 488), type any page number, and press Enter to jump immediately—or tap the floating Jump-to-Top arrow to return to page 1.'
      },
      {
        heading: '6. Cross-Page Transfer & Copy Selection as PNG',
        body: 'Lasso any solved problem or diagram, click the camera icon to copy a crisp 2× transparent PNG straight to your Windows clipboard, or click the transfer arrow to move it onto the next page in one Undo-safe step.'
      }
    ]
  },
  {
    id: 'zero-database-storage',
    category: 'Architecture',
    readTime: '3 min read',
    title: 'Why Real Windows Folders + Atomic JSON Beat Proprietary Databases',
    summary:
      'Your files belong on your drive—not locked inside an opaque binary blob. See how Notify stays crash-safe, Explorer-friendly, and sync-ready.',
    sections: [
      {
        heading: 'Your Original PDFs Stay 100% Untouched',
        body: 'Every folder you create inside Notify is a real folder inside your chosen Windows Vault (default: Documents\\Notify). Drop a textbook into File Explorer and chokidar syncs it straight into Notify automatically.'
      },
      {
        heading: 'Fast Per-Page Atomic Gzip Sidecars',
        body: 'Instead of rewriting a 200 MB PDF every time you draw a stroke, Notify stores each annotated page as a tiny quantized .json.gz file (~70% smaller) written via temp-file + rename so power outages never corrupt your notes.'
      },
      {
        heading: 'Rename PDFs Safely in File Explorer',
        body: 'Notify computes a fast 64 KB head+tail SHA-256 fingerprint for every PDF. If you rename a PDF outside Notify in Windows File Explorer, Notify matches its fingerprint and keeps every annotation linked.'
      }
    ]
  },
  {
    id: 'tablet-stylus-setup',
    category: 'Hardware',
    readTime: '4 min read',
    title: 'Setting Up Your Surface Pro, Wacom, or Huion Tablet for Zero-Latency Ink',
    summary:
      'Dial in Palm Rejection, Panning Lock, hardware pressure curves, and 240Hz coalesced pointer sampling for paper-like handwriting on Windows.',
    sections: [
      {
        heading: 'Enable Palm Rejection & Panning Lock Together',
        body: 'Toggle the shield icon on the floating toolbar to restrict drawing strictly to your stylus—touch fingers will only scroll and pinch-zoom. Pair it with Panning Lock in the top bar to eliminate horizontal canvas jitter.'
      },
      {
        heading: 'Stylus Tail Eraser & Coalesced 240Hz Sampling',
        body: 'Notify listens to native Windows Ink Pointer Events with getCoalescedEvents(), capturing every intermediate hardware sample between frames and auto-switching to Eraser when you flip your stylus tail.'
      }
    ]
  },
  {
    id: 'large-pdf-workflow',
    category: 'Workflow',
    readTime: '3 min read',
    title: 'Annotating 500-Page Textbooks & Lecture Slides Without Lag',
    summary:
      'How Notify streams huge PDFs over HTTP 206 byte ranges, inserts Organic Chem Hex pages between slides, and exports selectable vector PDFs.',
    sections: [
      {
        heading: 'HTTP Range Streaming + 14-Page LRU Cache',
        body: 'Notify streams PDFs directly off local disk through its custom notify-vault:// protocol and virtualizes pages via TanStack Virtual—keeping RAM low and scrolling locked at 60fps even on 488-page books.'
      },
      {
        heading: 'Mix PDF Slides with 17 Vector Paper Templates',
        body: 'Need extra scratch space right after slide 14? Click Add Page Below to insert Cornell, Organic Chem Hex, Engineering Grid, or College Ruled paper directly between PDF slides—then export only Bookmarked or Annotated pages.'
      }
    ]
  }
]

export const CHANGELOG_ITEMS = [
  {
    version: 'v1.0.0 — Release Build',
    date: 'December 2026',
    tag: 'Release',
    highlights: [
      'Packaged signed-ready Windows NSIS Installer (Notify-Setup-1.0.0.exe) and standalone Portable build (Notify-1.0.0-Portable.exe) with .notifybook file association.',
      'Custom high-DPI Notify desktop icon and verified production boot outside dev mode.'
    ]
  },
  {
    version: 'Phase 8 — Export, Search & Productivity',
    date: 'December 2026',
    tag: 'Export',
    highlights: [
      'Flattened Vector Annotated PDF export via pdf-lib preserving selectable original PDF text and supporting custom page ranges.',
      'Multi-Tab document bar, In-Doc Ctrl+F search across PDF text & annotations, editable .notify.zip archives, full Vault ZIP backup, Pomodoro timer, and Ctrl+/ Shortcuts Cheat Sheet.'
    ]
  },
  {
    version: 'Phase 7 — Rich Multimedia & Offline OCR',
    date: 'December 2026',
    tag: 'Rich Objects',
    highlights: [
      '4-corner resizable Text Boxes with local Windows font enumeration (queryLocalFonts) and RTL/LTR auto direction.',
      '100% offline KaTeX + mhchem math & chemistry equations, collapsible Sticky Notes, Ctrl+V image paste, page-anchored Voice Notes, and offline tesseract.js Handwriting OCR.'
    ]
  },
  {
    version: 'Phase 5 & 6 — Dual-Canvas Ink & All Precision Tools Free',
    date: 'December 2026',
    tag: 'Ink Engine',
    highlights: [
      '60–120fps dual-canvas perfect-freehand ink engine with 6 pen profiles, multiply highlighter, true vector partial split-eraser, Hold-to-Shape snapping, and unlimited color swatches + Eyedropper.',
      '16 geometric shapes (incl. X-Y Axes, Hexagon, Pentagon, Octagon), Freehand/Rect Lasso with per-type recoloring, Copy Page/Selection as PNG, magnetic Ruler, 180°/360° Protractor, and fading Laser Pointer.'
    ]
  },
  {
    version: 'Phase 1–4 — Windows 11 Shell, Zero-DB Vault & Virtualized PDFs',
    date: 'December 2026',
    tag: 'Core',
    highlights: [
      'Frameless Windows 11 Mica shell with 4 themes (Dark Studio, Light Paper, Warm Sepia, OLED Black) and 8 accents.',
      'Zero-database local Windows vault mirroring real folders, atomic .json.gz sidecars, SHA-256 rename reconnect, chokidar live sync, animated Library UI, and 17 vector paper templates.'
    ]
  }
]

export const FAQ_ITEMS = [
  {
    q: 'Is Notify really 100% free with no Pro subscription?',
    a: 'Yes. Every single feature—including Ruler, Protractor, Laser Pointer, 4-Corner Text Boxes, Local Windows Fonts, Offline Handwriting OCR, KaTeX Math & Chemistry, Voice Notes, Unlimited Color Swatches, and Vector PDF Export—is built in and completely free.'
  },
  {
    q: 'Where are my PDFs and notebooks stored on Windows?',
    a: 'Directly inside your chosen local Windows folder (default: Documents\\Notify). Every folder you create in Notify is a real Windows folder, and your original PDFs stay untouched and directly openable in File Explorer. Zero database required.'
  },
  {
    q: 'Can I sync my Notify library across PCs using OneDrive, Google Drive, or Syncthing?',
    a: 'Yes! Because Notify stores real folders, untouched PDFs, and atomic per-page JSON sidecars instead of a locked monolithic database, simply pick a folder inside your OneDrive, Dropbox, or Syncthing directory as your Vault.'
  },
  {
    q: 'Does Notify work smoothly with both a mouse/trackpad and a stylus pen tablet?',
    a: 'Yes. Mouse and trackpad users get velocity-smoothed organic ink via perfect-freehand plus Hold-to-Shape snapping. Surface, Wacom, Huion, and XP-Pen stylus users get 240Hz coalesced sampling, hardware pressure, Palm Rejection, and automatic tail-eraser switching.'
  },
  {
    q: 'When I export an annotated PDF, does the original text stay selectable?',
    a: 'Yes. Notify uses pdf-lib to inject your ink, shapes, and text as crisp vector objects directly onto the original PDF pages rather than rasterizing them into blurry images—so original textbook text stays sharp and selectable.'
  },
  {
    q: 'Does Handwriting OCR or KaTeX require an internet connection?',
    a: 'No. Both KaTeX (with mhchem chemistry support and all math fonts) and tesseract.js WASM handwriting recognition run 100% locally on your Windows machine with zero cloud APIs or telemetry.'
  }
]
