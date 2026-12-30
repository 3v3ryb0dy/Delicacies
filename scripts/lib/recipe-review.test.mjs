import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseRecipeBody } from '../../src/lib/recipe-body.ts'
import { reviewRecipe, reviewVariantMetadata } from './recipe-review.mjs'

const source = '## Zutaten\n### Teig\n- 1 Ei\n## Zubereitung\n### Teig\n> Ei verquirlen.'
const images = [{ slug: 'test', prompt: 'Egg', alt: 'Ei' }]
function review(body, records = images, fields = {}) {
  return reviewRecipe(
    { slug: 'test', image: 'images/test', imageAlt: 'Ei', body, ...fields },
    parseRecipeBody(body),
    records,
    new Set(['test', 'reis'])
  )
}

test('photo and prompt are required independently', () => {
  assert.equal(review(source).length, 0)
  assert.match(review(source, [])[0], /prompt/)
  assert.match(review(source, images, { image: undefined })[0], /imageAlt/)
  assert.match(review(source, images, { imageAlt: ' ' })[0], /imageAlt/)
})

test('Gemini variants share the original JPEG regardless of button order', () => {
  const settings = { mode: 'Gemini – Nano Banana 3', crop: 10, center: 50 }
  const base = { ...images[0], ...settings, slug: 'pork', originalJpeg: 'pork.jpeg' }
  const edit = { ...images[0], ...settings, referenceImages: ['pork.jpeg', 'chicken.jpg'] }
  const check = (changes = {}, reference = base) =>
    review(source, [{ ...edit, ...changes }, reference], { variantImages: ['test', 'pork'] })

  assert.deepEqual(check(), [])
  assert.match(check({ referenceImages: ['chicken.jpg', 'pork.jpeg'] })[0], /first reference/)
  assert.match(check({ referenceImages: undefined })[0], /first reference/)
  assert.match(check({}, { ...base, originalJpeg: 'pork.webp' })[0], /originalJpeg/)
  assert.match(check({ originalJpeg: 'chicken.jpeg' })[0], /originalJpeg/)
  assert.match(check({ mode: undefined })[0], /Gemini mode/)
  for (const change of [{ crop: 8 }, { center: 48 }, { crop: undefined }, { center: undefined }]) {
    assert.match(check(change)[0], /crop and center/)
  }
  assert.match(check({ crop: 14 }, { ...base, crop: 14 })[0], /crop and center/)
})

test('checks headings in each method and rejects duplicate sections', () => {
  assert.match(review(source.replace('### Teig', '### Creme'))[0], /component/)
  assert.match(review(source + '\n## Zubereitung (Thermomix)\n### Creme\n> Mischen.')[0], /Thermomix/)
  assert.match(review(source + '\n## Zutaten')[0], /repeated/)
})

test('pairings accept plain suggestions and sibling links, reject self and malformed links', () => {
  const pairing = (label) => review(source + '\n\nPassende Beilagen: ' + label + '.')
  assert.deepEqual(pairing('Salat und [Reis](reis.md)'), [])
  assert.match(pairing('[Ei](test.md)')[0], /itself/)
  assert.match(pairing('[Reis](recipes/reis.md)')[0], /malformed/)
})

test('catches recipe links swallowed by a preparation paragraph', () => {
  assert.match(review(source + '\nPasst zu [Reis](reis.md).')[0], /outside/)
})

test('ingredient and component recipe links resolve only to other cookbook recipes', () => {
  const withItem = (item) => review(source.replace('- 1 Ei', '- ' + item))
  assert.deepEqual(withItem('100 g [Reis](reis.md)'), [])
  assert.deepEqual(review(source.replace('### Teig', '### [Teig](reis.md)')), [])
  assert.match(withItem('[Ei](test.md)')[0], /itself/)
  assert.match(withItem('[Reis](unknown.md)')[0], /missing/)
  for (const bad of ['[Ei](../test.md)', '[Ei](https://example.org)', '[Ei](test.md', '[](reis.md)'])
    assert.match(withItem(bad)[0], /malformed/)
})

test('component alternatives preserve method headings and require valid sibling targets', () => {
  const alternate = (id) => review(source.replace('### Teig', `### Teig (alternativ [Reis](${id}.md))`))
  assert.deepEqual(alternate('reis'), [])
  assert.match(alternate('test')[0], /itself/)
  assert.match(alternate('unknown')[0], /missing/)
  assert.ok(alternate('../reis').some((issue) => issue.includes('malformed')))
})

test('variant metadata requires distinct images and requires sources only when cited', () => {
  const variants = [{ label: 'A' }, { label: 'B' }]
  assert.deepEqual(reviewVariantMetadata({ slug: 'test', variantImages: ['test', 'other'] }, variants), [])
  assert.match(
    reviewVariantMetadata(
      { slug: 'test', variantImages: ['test', 'other'], source: 'https://example.org' },
      variants
    )[0],
    /source/
  )
  assert.match(
    reviewVariantMetadata(
      { slug: 'test', variantImages: ['test', 'other'], variantSources: ['https://example.org'] },
      variants
    )[0],
    /source/
  )
  assert.deepEqual(
    reviewVariantMetadata(
      {
        slug: 'test',
        variantImages: ['test', 'other'],
        source: 'https://example.org',
        variantSources: ['https://example.org', 'https://example.org/b']
      },
      variants
    ),
    []
  )
  assert.match(reviewVariantMetadata({ slug: 'test', variantImages: ['other', 'test'] }, variants)[0], /distinct image/)
})
