import {
  BRAND_COLORS,
  BRAND_FONTS,
  BRAND_KIT_INTRO,
  BRAND_RULES,
  BRAND_SECTIONS,
  type BrandItem,
} from '@/config/brand-kit';
import { Card, pBtnQuiet, pLink } from '../layout';

/**
 * Brand kit: logos, letterhead, bulletin ads, QR codes, colors, and fonts for
 * promoting the Guild. The list lives in src/config/brand-kit.ts.
 */
export default function BrandKitPage() {
  return (
    <div className="flex flex-col gap-6 font-sans">
      <p className="max-w-[70ch]">{BRAND_KIT_INTRO}</p>

      {BRAND_SECTIONS.map((s) => (
        <Card key={s.id} title={s.title}>
          <p className="text-ash max-w-[70ch]">{s.intro}</p>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {s.items.map((item) => (
              <BrandTile key={item.title} item={item} />
            ))}
          </ul>
        </Card>
      ))}

      <Card title="Colors and fonts">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BRAND_COLORS.map((c) => (
            <li key={c.hex} className="border-mortar flex items-center gap-3 rounded-md border p-3">
              <span
                className="border-mortar h-12 w-12 shrink-0 rounded-sm border"
                style={{ background: c.hex }}
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block font-semibold">{c.name}</span>
                <span className="block font-mono text-[0.9rem]">{c.hex}</span>
                <span className="text-ash block text-[0.85rem]">{c.use}</span>
              </span>
            </li>
          ))}
        </ul>
        <ul className="mt-4 flex flex-col gap-1">
          {BRAND_FONTS.map((f) => (
            <li key={f.name}>
              <a href={f.href} target="_blank" rel="noopener noreferrer" className={pLink}>
                {f.name}
              </a>{' '}
              <span className="text-ash">for {f.use.toLowerCase()}. Free from Google Fonts.</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Using the files">
        <ul className="flex max-w-[70ch] list-disc flex-col gap-1.5 pl-5">
          {BRAND_RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function BrandTile({ item }: { item: BrandItem }) {
  return (
    <li className="border-mortar flex min-w-0 flex-col rounded-md border bg-white">
      {item.preview && (
        <div
          className={`border-mortar flex h-40 items-center justify-center rounded-t-md border-b p-4 ${
            item.dark ? 'bg-charcoal' : 'bg-white'
          }`}
        >
          <img
            src={item.preview}
            alt=""
            className="max-h-full max-w-full object-contain"
            loading="lazy"
          />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div>
          <h3 className="font-semibold">{item.title}</h3>
          {item.note && <p className="text-ash text-[0.9rem]">{item.note}</p>}
        </div>
        <div className="mt-auto flex flex-wrap gap-2">
          {item.files.map((f) => (
            <a
              key={f.href}
              href={f.href}
              download
              className={`${pBtnQuiet} text-[0.85rem]`}
              aria-label={`Download ${item.title}, ${f.label}${f.label === f.format ? '' : ` (${f.format})`}`}
            >
              {f.label}
              {f.label !== f.format && (
                <span className="ml-1 font-normal opacity-75">{f.format}</span>
              )}
            </a>
          ))}
        </div>
      </div>
    </li>
  );
}
