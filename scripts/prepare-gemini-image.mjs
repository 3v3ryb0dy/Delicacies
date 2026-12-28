import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { validCrop } from './lib/gemini-image.mjs'
import { writeWebP } from './lib/write-webp.mjs'

export async function correctGeminiPhoto(source, { crop = 0, center = 50 } = {}) {
  const image = sharp(source)
  const { format, width, height } = await image.metadata()
  if (format !== 'jpeg' || width * 3 !== height * 4) throw new Error('Use an original 4:3 Gemini JPEG.')
  if (!validCrop(crop, center)) {
    throw new Error('Use a crop of 0–12 percent and a horizontal center that keeps the crop inside the image.')
  }
  if (crop > 0) {
    // Match the comparison sheet: round to eight pixels for an even 4:3 crop.
    const w = 8 * Math.round((width * (1 - crop / 100)) / 8)
    const h = (w * 3) / 4
    const left = Math.max(0, Math.min(width - w, Math.round(width * (center / 100) - w / 2)))
    image.extract({ width: w, height: h, left, top: Math.round((height - h) / 2) })
  }
  return image
    .modulate({ saturation: 1.04 })
    .linear([1.107, 1.067, 1.015], [-12, -12, -12])
    .jpeg({ quality: 97, chromaSubsampling: '4:4:4' })
    .toBuffer()
}

async function main() {
  const { values, positionals } = parseArgs({
    options: {
      crop: { type: 'string', default: '0' },
      center: { type: 'string', default: '50' },
      force: { type: 'boolean' }
    },
    allowPositionals: true
  })
  const [source, target] = positionals
  if (positionals.length !== 2 || !/\.jpe?g$/i.test(source) || !/\.webp$/i.test(target)) {
    throw new Error('Usage: npm run images:gemini -- original.jpeg output.webp [--crop 10] [--center 50] [--force]')
  }
  const jpeg = await correctGeminiPhoto(source, { crop: Number(values.crop), center: Number(values.center) })
  await writeWebP(jpeg, target, { overwrite: values.force })
  console.log(`Gemini color correction applied: ${target}`)
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error.code === 'EEXIST' ? 'Output already exists. Use --force to replace it.' : error.message)
    process.exitCode = 1
  })
}
