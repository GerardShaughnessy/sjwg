/**
 * The portal's Brand kit: files officers use to promote the Guild.
 * The files live in public/brand-kit and are rebuilt by
 * ~/Custom/sjwg-print/export-brand-kit.mjs. Add a file there, then list it here.
 * Only put finished, current pieces here: nothing with retired wording
 * (for example "Need a tradesman?").
 */
export interface BrandFile {
  label: string;
  href: string;
  /** Short format note shown on the button, e.g. "PNG" or "Word". */
  format: string;
}

export interface BrandItem {
  title: string;
  note?: string;
  /** Preview image. Omit for files with no useful preview. */
  preview?: string;
  /** Show the preview on a dark tile (for ivory logos). */
  dark?: boolean;
  files: BrandFile[];
}

export interface BrandSection {
  id: string;
  title: string;
  intro: string;
  items: BrandItem[];
}

const K = '/brand-kit';

const logo = (title: string, name: string, note?: string, dark = false): BrandItem => ({
  title,
  note,
  dark,
  preview: `${K}/logos/${name}.svg`,
  files: [
    { label: 'PNG', href: `${K}/logos/${name}.png`, format: 'PNG' },
    { label: 'SVG', href: `${K}/logos/${name}.svg`, format: 'SVG' },
  ],
});

const qr = (title: string, name: string, url: string): BrandItem => ({
  title,
  note: url,
  preview: `${K}/qr/${name}.svg`,
  files: [
    { label: 'PNG', href: `${K}/qr/${name}.png`, format: 'PNG' },
    { label: 'SVG', href: `${K}/qr/${name}.svg`, format: 'SVG' },
  ],
});

const ad = (title: string, size: string, preview = true): BrandItem => ({
  title,
  preview: preview ? `${K}/bulletin-ads/sjwg-bulletin-half-page-${size}-color.png` : undefined,
  files: [
    {
      label: 'Color',
      href: `${K}/bulletin-ads/sjwg-bulletin-half-page-${size}-color.png`,
      format: 'PNG',
    },
    {
      label: 'Black and white',
      href: `${K}/bulletin-ads/sjwg-bulletin-half-page-${size}-bw.png`,
      format: 'PNG',
    },
  ],
});

export const BRAND_KIT_INTRO =
  'Files for promoting the Guild: logos, letterhead, bulletin ads, and QR codes. Use PNG for documents, email, and social posts. Use SVG for printing and signs, because it stays sharp at any size.';

export const BRAND_SECTIONS: BrandSection[] = [
  {
    id: 'logos',
    title: 'Logos',
    intro:
      'The seal is the main logo. Use the wordmark where a wide name fits better, and the monogram or St. Joseph where space is small. Use the white and ivory versions on dark backgrounds.',
    items: [
      logo('Seal', 'sjwg-seal', 'The main logo'),
      logo('Seal, brown', 'sjwg-seal-brown'),
      logo('Seal, white', 'sjwg-seal-white', 'For dark backgrounds', true),
      logo('Seal, black', 'sjwg-seal-black', 'For one-color printing'),
      logo('Wordmark', 'sjwg-wordmark-olive'),
      logo('Wordmark, ivory', 'sjwg-wordmark-ivory', 'For dark backgrounds', true),
      logo('Monogram', 'sjwg-monogram-olive', 'For small items'),
      logo('Monogram, ivory', 'sjwg-monogram-ivory', 'For dark backgrounds', true),
      logo('St. Joseph', 'sjwg-st-joseph'),
      logo('St. Joseph, brown', 'sjwg-st-joseph-brown'),
      logo('St. Joseph, white', 'sjwg-st-joseph-white', 'For dark backgrounds', true),
      logo('St. Joseph, solid', 'sjwg-st-joseph-solid', 'For small items and one-color printing'),
      logo('St. Joseph, no text', 'sjwg-st-joseph-no-text'),
    ],
  },
  {
    id: 'letterhead',
    title: 'Letterhead and envelopes',
    intro:
      'For letters from the Guild. Open the Word file in Word or Google Docs and type over the placeholders.',
    items: [
      {
        title: 'Letterhead',
        note: 'US Letter. Header and footer repeat on every page.',
        preview: `${K}/letterhead/preview.png`,
        files: [
          { label: 'Word template', href: `${K}/letterhead/sjwg-letterhead.docx`, format: 'Word' },
          {
            label: 'Blank, color',
            href: `${K}/letterhead/sjwg-letterhead-color.pdf`,
            format: 'PDF',
          },
          {
            label: 'Blank, black and white',
            href: `${K}/letterhead/sjwg-letterhead-bw.pdf`,
            format: 'PDF',
          },
        ],
      },
      {
        title: 'Envelopes',
        note: 'Return address and seal, ready for Vistaprint.',
        files: [
          { label: '#10 envelope', href: `${K}/envelopes/sjwg-envelope-10.pdf`, format: 'PDF' },
          { label: 'A7 envelope', href: `${K}/envelopes/sjwg-envelope-a7.pdf`, format: 'PDF' },
        ],
      },
    ],
  },
  {
    id: 'ads',
    title: 'Parish bulletin ads',
    intro:
      'Half-page ads in three sizes. Send the one that matches the bulletin’s ad box, in color or black and white.',
    items: [
      ad('Wide, 7.5 × 4.875 in', 'wide-7.5x4.875in'),
      ad('Tall, 3.625 × 9.75 in', 'tall-3.625x9.75in'),
      ad('Small, 4.75 × 3.625 in', 'small-4.75x3.625in'),
    ],
  },
  {
    id: 'qr',
    title: 'QR codes',
    intro: 'Each one opens a page on sjwg.org.',
    items: [
      qr('Home page', 'sjwg-qr-home', 'sjwg.org'),
      qr('Donate', 'sjwg-qr-donate', 'sjwg.org/donate'),
      qr('Get involved', 'sjwg-qr-get-involved', 'sjwg.org/get-involved'),
      qr('Events', 'sjwg-qr-events', 'sjwg.org/events'),
    ],
  },
];

/** The brand guide's palette (JT Graphic Designs, October 2026). */
export const BRAND_COLORS = [
  { name: 'Deep Olive', hex: '#43402A', use: 'Main color: text, dark bands' },
  { name: 'Earth Brown', hex: '#483223', use: 'Buttons, accents' },
  { name: 'Mustard', hex: '#A37820', use: 'Lines and trim' },
  { name: 'Warm Ivory', hex: '#F3EAD5', use: 'Backgrounds' },
];

export const BRAND_FONTS = [
  {
    name: 'Libre Caslon Text',
    use: 'Headings',
    href: 'https://fonts.google.com/specimen/Libre+Caslon+Text',
  },
  { name: 'Archivo', use: 'Body text', href: 'https://fonts.google.com/specimen/Archivo' },
];

export const BRAND_RULES = [
  'Use the files as they are. Don’t stretch, recolor, or redraw the logos.',
  'Never use the line “Need a tradesman?” in anything for the Guild.',
  'Check with Gerard before making a new print piece, so the wording matches the site.',
];
