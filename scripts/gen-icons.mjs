// Generates the extension icons as PNGs without any image dependency:
// a dark rounded square with an emerald "gate" ring, drawn pixel by pixel
// and encoded with a minimal PNG writer (zlib is built into Node).
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0 // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function drawIcon(size) {
  const px = Buffer.alloc(size * size * 4)
  const c = (size - 1) / 2
  const radius = size * 0.22 // rounded-square corner radius
  const ringR = size * 0.3
  const ringW = Math.max(1.2, size * 0.075)
  const gapHalf = size * 0.09 // opening at the top of the ring: the "gate"

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      // rounded-square coverage
      const dx = Math.max(Math.abs(x - c) - (c - radius), 0)
      const dy = Math.max(Math.abs(y - c) - (c - radius), 0)
      const dCorner = Math.hypot(dx, dy) - radius
      const bgA = Math.max(0, Math.min(1, 0.5 - dCorner))
      if (bgA <= 0) continue

      // background: near-black zinc
      let r = 14, g = 14, b = 16

      // emerald ring with a gap at the top
      const dist = Math.hypot(x - c, y - c)
      const ringD = Math.abs(dist - ringR) - ringW / 2
      const inGap = y - c < -gapHalf && Math.abs(x - c) < gapHalf
      if (!inGap) {
        const ringA = Math.max(0, Math.min(1, 0.5 - ringD))
        r = r + (52 - r) * ringA
        g = g + (211 - g) * ringA
        b = b + (153 - b) * ringA
      }
      // vertical bar dropping into the gap (the "latch")
      if (Math.abs(x - c) < ringW / 2 && y - c > -ringR - ringW && y - c < -ringR * 0.25) {
        r = 52; g = 211; b = 153
      }

      px[i] = Math.round(r)
      px[i + 1] = Math.round(g)
      px[i + 2] = Math.round(b)
      px[i + 3] = Math.round(255 * bgA)
    }
  }
  return encodePng(size, px)
}

mkdirSync(join(root, 'public/icons'), { recursive: true })
for (const size of [16, 32, 48, 128]) {
  writeFileSync(join(root, `public/icons/icon${size}.png`), drawIcon(size))
}
console.log('icons generated')
