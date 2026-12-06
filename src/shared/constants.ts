export const FOLDER_COLORS = [
  { id: 'lime', label: 'Lime', hex: '#a3e635' },
  { id: 'coral', label: 'Coral', hex: '#fb5d5d' },
  { id: 'purple', label: 'Purple', hex: '#a855f7' },
  { id: 'teal', label: 'Teal', hex: '#2f9e9e' },
  { id: 'royal', label: 'Royal Blue', hex: '#5b7cfa' },
  { id: 'sky', label: 'Sky', hex: '#38bdf8' },
  { id: 'emerald', label: 'Emerald', hex: '#10b981' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' },
  { id: 'orange', label: 'Tangerine', hex: '#fb923c' },
  { id: 'rose', label: 'Rose', hex: '#f43f5e' },
  { id: 'pink', label: 'Pink', hex: '#ec4899' },
  { id: 'indigo', label: 'Indigo', hex: '#6366f1' },
  { id: 'cyan', label: 'Cyan', hex: '#06b6d4' },
  { id: 'sage', label: 'Sage', hex: '#84a98c' },
  { id: 'sand', label: 'Warm Sand', hex: '#d4a373' },
  { id: 'slate', label: 'Slate', hex: '#64748b' }
] as const

export const SPINE_COLORS = [
  '#e0483e',
  '#5e4b3c',
  '#4f46e5',
  '#0d9488',
  '#d97706',
  '#db2777',
  '#2563eb',
  '#16a34a',
  '#7c3aed',
  '#3f3f46'
] as const

export const PAGE_SIZES = {
  a4: { label: 'A4 Portrait', width: 595, height: 842 },
  'a4-landscape': { label: 'A4 Landscape', width: 842, height: 595 },
  letter: { label: 'US Letter', width: 612, height: 792 },
  'slide-16-9': { label: 'Widescreen 16:9', width: 960, height: 540 },
  'slide-4-3': { label: 'Classic 4:3', width: 800, height: 600 },
  legal: { label: 'Legal', width: 612, height: 1008 }
} as const

export type PageSizeId = keyof typeof PAGE_SIZES

export const NOTIFY_INTERNAL_DIR = '.notify'
export const NOTIFY_TRASH_DIR = '.notify-trash'
export const NOTIFY_ELEMENTS_DIR = '.notify-elements'
export const NOTIFY_VAULT_FILE = '.notify-vault.json'
export const NOTIFY_BOOK_EXT = '.notifybook'
