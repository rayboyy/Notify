import { z } from 'zod'

export const RevisionFlagSchema = z.enum(['none', 'red', 'amber', 'green'])

export const PaperTemplateSchema = z.enum([
  'blank',
  'ruled-narrow',
  'ruled-wide',
  'ruled-college',
  'cornell',
  'separator-margin',
  'separator-split',
  'grid-5mm',
  'grid-10mm',
  'grid-engineering',
  'dot-grid',
  'isometric',
  'hex-chem',
  'columns-2',
  'checklist',
  'weekly-planner',
  'music-staff'
])

export const CoverConfigSchema = z.object({
  mode: z.enum(['tactile', 'pdf-thumbnail', 'custom-image']).default('tactile'),
  style: z
    .enum(['kraft', 'leather', 'linen', 'matte', 'pastel', 'minimal-grid', 'gradient'])
    .default('kraft'),
  coverColor: z.string().default('#a8937f'),
  spineColor: z.string().default('#e0483e'),
  labelText: z.string().optional(),
  showLabel: z.boolean().default(true),
  customImageAsset: z.string().optional()
})

export const PageRefSchema = z.object({
  id: z.string(),
  kind: z.enum(['pdf', 'template', 'image']),
  pdfPageIndex: z.number().int().min(0).optional(),
  template: PaperTemplateSchema.optional(),
  paperColor: z.string().default('#ffffff'),
  lineColor: z.string().optional(),
  lineSpacing: z.number().default(28),
  imageAsset: z.string().optional(),
  width: z.number().positive(),
  height: z.number().positive(),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  bookmarked: z.boolean().default(false),
  bookmarkTitle: z.string().optional(),
  flag: RevisionFlagSchema.default('none'),
  hasAnnotations: z.boolean().default(false),
  hasAudio: z.boolean().default(false)
})

export const InkPointSchema = z.tuple([z.number(), z.number(), z.number()])

export const StrokeSchema = z.object({
  id: z.string(),
  tool: z.enum([
    'ballpoint',
    'fountain',
    'brush',
    'pencil',
    'technical',
    'calligraphy',
    'highlighter'
  ]),
  color: z.string(),
  size: z.number().positive(),
  opacity: z.number().min(0).max(1),
  thinning: z.number().min(-1).max(1),
  smoothing: z.number().min(0).max(1),
  streamline: z.number().min(0).max(1),
  dash: z.enum(['solid', 'dashed', 'dotted']).default('solid'),
  blendMode: z.enum(['source-over', 'multiply', 'screen']).default('source-over'),
  points: z.array(InkPointSchema),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  zIndex: z.number().int()
})

export const ShapeSchema = z.object({
  id: z.string(),
  shapeType: z.enum([
    'line',
    'arrow',
    'double-arrow',
    'curved-arrow',
    'rect',
    'rounded-rect',
    'ellipse',
    'triangle-eq',
    'triangle-right',
    'diamond',
    'pentagon',
    'hexagon',
    'octagon',
    'star',
    'callout',
    'axes-2d',
    'arc'
  ]),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  rotation: z.number().default(0),
  points: z.array(z.tuple([z.number(), z.number()])).optional(),
  strokeColor: z.string(),
  strokeWidth: z.number().min(0),
  fillColor: z.string().default('transparent'),
  opacity: z.number().min(0).max(1).default(1),
  dash: z.enum(['solid', 'dashed', 'dotted']).default('solid'),
  zIndex: z.number().int()
})

export const TextBoxItemSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number().min(80).default(240),
  h: z.number().min(36).default(64),
  text: z.string().default(''),
  fontFamily: z.string().default('"Plus Jakarta Sans Variable", sans-serif'),
  fontSize: z.number().min(10).max(72).default(15),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  underline: z.boolean().default(false),
  align: z.enum(['left', 'center', 'right']).default('left'),
  color: z.string().default('#f4f4f6'),
  bgColor: z.string().default('transparent'),
  zIndex: z.number().int().default(10)
})

export const MathBoxItemSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  latex: z.string().default('\\ce{2H2 + O2 -> 2H2O}'),
  fontSize: z.number().min(12).max(48).default(20),
  color: z.string().default('#f4f4f6'),
  displayMode: z.boolean().default(true),
  zIndex: z.number().int().default(12)
})

export const StickyNoteItemSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number().min(140).default(200),
  h: z.number().min(100).default(150),
  text: z.string().default(''),
  color: z.string().default('#fef08a'),
  collapsed: z.boolean().default(false),
  zIndex: z.number().int().default(15)
})

export const ImageItemSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number().min(32).default(260),
  h: z.number().min(32).default(180),
  assetFileName: z.string(),
  opacity: z.number().min(0.1).max(1).default(1),
  borderRadius: z.number().min(0).max(32).default(6),
  zIndex: z.number().int().default(8)
})

export const AudioPinItemSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  audioFileName: z.string(),
  label: z.string().default('Voice Note'),
  durationSec: z.number().min(0).default(0),
  createdAt: z.string()
})

export const PageAnnotationDataSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  pageId: z.string(),
  updatedAt: z.string(),
  strokes: z.array(StrokeSchema).default([]),
  shapes: z.array(ShapeSchema).default([]),
  textBoxes: z.array(TextBoxItemSchema).default([]),
  mathBoxes: z.array(MathBoxItemSchema).default([]),
  stickyNotes: z.array(StickyNoteItemSchema).default([]),
  images: z.array(ImageItemSchema).default([]),
  audioPins: z.array(AudioPinItemSchema).default([])
})

export const NotebookManifestSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string(),
  title: z.string(),
  kind: z.enum(['pdf', 'notebook']),
  sourcePdfName: z.string().nullable().default(null),
  sourceFingerprint: z.string().nullable().default(null),
  cover: CoverConfigSchema.default({
    mode: 'tactile',
    style: 'kraft',
    coverColor: '#a8937f',
    spineColor: '#e0483e',
    showLabel: true
  }),
  defaultTemplate: PaperTemplateSchema.default('ruled-college'),
  defaultPaperColor: z.string().default('#1b1b22'),
  pages: z.array(PageRefSchema).default([]),
  tags: z.array(z.string()).default([]),
  favorite: z.boolean().default(false),
  flag: RevisionFlagSchema.default('none'),
  lastPageIndex: z.number().int().min(0).default(0),
  lastZoom: z.number().positive().default(1),
  lastOpenedAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string()
})

export const FolderMetaSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  color: z.string().nullable().default('#5b7cfa'),
  icon: z.string().nullable().default(null),
  pinned: z.boolean().default(false),
  sortBy: z.enum(['name', 'modified', 'created', 'opened', 'pages', 'size']).default('name'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  createdAt: z.string(),
  updatedAt: z.string()
})

export const NotifyBookMarkerSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  notebookId: z.string(),
  title: z.string()
})

export const TrashMetaSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  trashId: z.string(),
  kind: z.enum(['folder', 'pdf', 'notebook']),
  name: z.string(),
  originalRelDir: z.string(),
  originalEntryName: z.string(),
  notebookId: z.string().optional(),
  deletedAt: z.string(),
  sizeBytes: z.number().int().min(0).default(0)
})

export type RevisionFlag = z.infer<typeof RevisionFlagSchema>
export type PaperTemplate = z.infer<typeof PaperTemplateSchema>
export type CoverConfig = z.infer<typeof CoverConfigSchema>
export type PageRef = z.infer<typeof PageRefSchema>
export type InkPoint = z.infer<typeof InkPointSchema>
export type Stroke = z.infer<typeof StrokeSchema>
export type Shape = z.infer<typeof ShapeSchema>
export type TextBoxItem = z.infer<typeof TextBoxItemSchema>
export type MathBoxItem = z.infer<typeof MathBoxItemSchema>
export type StickyNoteItem = z.infer<typeof StickyNoteItemSchema>
export type ImageItem = z.infer<typeof ImageItemSchema>
export type AudioPinItem = z.infer<typeof AudioPinItemSchema>
export type PageAnnotationData = z.infer<typeof PageAnnotationDataSchema>
export type NotebookManifest = z.infer<typeof NotebookManifestSchema>
export type FolderMeta = z.infer<typeof FolderMetaSchema>
export type NotifyBookMarker = z.infer<typeof NotifyBookMarkerSchema>
export type TrashMeta = z.infer<typeof TrashMetaSchema>
