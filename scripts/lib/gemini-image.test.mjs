import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import { correctGeminiPhoto } from '../prepare-gemini-image.mjs'

const original = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#888888' } })
  .composite([
    { input: { create: { width: 200, height: 300, channels: 3, background: '#b76428' } }, left: 200, top: 0 }
  ])
  .jpeg()
  .toBuffer()

test('Gemini correction preserves framing by default and matches the approved color settings', async () => {
  const expected = await sharp(original)
    .modulate({ saturation: 1.04 })
    .linear([1.107, 1.067, 1.015], [-12, -12, -12])
    .jpeg({ quality: 97, chromaSubsampling: '4:4:4' })
    .toBuffer()
  assert.deepEqual(await correctGeminiPhoto(original), expected)
})

test('Gemini crop preserves 4:3 and shifts the framing without resizing', async () => {
  const result = await correctGeminiPhoto(original, { crop: 12, center: 48 })
  const { data, info } = await sharp(result).raw().toBuffer({ resolveWithObject: true })
  assert.deepEqual([info.width, info.height], [352, 264])
  // The left edge moves to x=16, so the color boundary moves from 200 to 184.
  const red = (x) => data[x * info.channels]
  assert.ok(red(180) < 160 && red(188) > 160)
})

test('Gemini correction rejects WebPs, other aspect ratios and invalid crops', async () => {
  await assert.rejects(correctGeminiPhoto(await sharp(original).webp().toBuffer()), /JPEG/)
  await assert.rejects(correctGeminiPhoto(await sharp(original).resize(300, 300).toBuffer()), /4:3/)
  for (const options of [{ crop: -1 }, { crop: 13 }, { crop: NaN }, { crop: 10, center: 96 }, { center: 45 }]) {
    await assert.rejects(correctGeminiPhoto(original, options), /crop/)
  }
})
