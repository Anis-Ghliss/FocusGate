// Rasterizes the vector brand assets (assets/*.svg) into the PNG sizes the
// extension manifest and the Chrome Web Store listing need. Uses the Chromium
// bundled with Playwright (already a dev dependency) so anti-aliasing matches
// what users actually see. Run with `npm run icons` after changing the logo.
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const asset = (p) => readFileSync(join(root, p), 'utf8')

const iconSvg = asset('assets/icon.svg')
const promoSvg = asset('assets/promo.svg')

mkdirSync(join(root, 'public/icons'), { recursive: true })

/** Injects explicit pixel dimensions so the SVG renders at exactly w×h. */
const sized = (svg, w, h) => svg.replace('<svg ', `<svg width="${w}" height="${h}" `)

const browser = await chromium.launch()
const page = await browser.newPage()

async function render(svg, w, h, outPath, { opaque = false } = {}) {
  await page.setViewportSize({ width: w, height: h })
  await page.setContent(
    `<!doctype html><meta charset="utf8"><style>html,body{margin:0}svg{display:block}</style>${sized(svg, w, h)}`,
    { waitUntil: 'networkidle' },
  )
  const el = await page.$('svg')
  await el.screenshot({ path: join(root, outPath), omitBackground: !opaque })
  console.log(`  ${outPath}  (${w}×${h})`)
}

console.log('rendering brand assets…')
// Extension + store icon set (transparent rounded corners).
for (const size of [16, 32, 48, 128]) {
  await render(iconSvg, size, size, `public/icons/icon${size}.png`)
}
// Store assets (kept out of the extension bundle; upload these to the listing).
mkdirSync(join(root, 'assets/store'), { recursive: true })
await render(iconSvg, 128, 128, 'assets/store/store-icon-128.png')
await render(promoSvg, 440, 280, 'assets/store/promo-440x280.png', { opaque: true })

await browser.close()
console.log('done.')

// Touch a marker so `npm run build` can assert icons exist without a browser.
writeFileSync(join(root, 'public/icons/.generated'), new Date().toISOString())
