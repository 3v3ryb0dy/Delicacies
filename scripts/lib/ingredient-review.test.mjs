import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reviewIngredients } from './ingredient-review.mjs'
import { linkIngredients } from '../../src/lib/ingredient-mentions.ts'

function review(items, ...paragraphs) {
  return reviewIngredients({}, { ingredients: [{ items }], preparation: [{ paragraphs }] })
}

test('every component and method must cover even optional and combined rows', () => {
  const ingredients = [
    { title: 'Teig', items: ['Salz, Pfeffer', 'n.B. Sesam'] },
    { title: 'Sauce', items: ['Salz'] }
  ]
  const preparation = [{ paragraphs: ['Mit Salz, Pfeffer und Sesam würzen.'] }, { paragraphs: ['Salzen.'] }]
  const issues = reviewIngredients(
    {},
    { ingredients, preparation, thermomixPreparation: [{ paragraphs: ['Salzen.'] }, preparation[1]] }
  )
  assert.equal(issues.length, 2)
  assert.match(issues.join(), /Thermomix \/ Teig.*Pfeffer.*Sesam/)
})
test('reports additions absent from the list and misspelled references', () => {
  assert.match(review(['Salz'], 'Salz und ½ TL gemahlenen Kreuzkümmel mischen.').join(), /Kreuzkümmel/)
  assert.match(review(['200 g Butter'], '200 g Buter schmelzen.').join(), /Butter/)
  assert.match(review(['Salz'], 'Mit Salz und Pfeffer würzen.').join(), /Pfeffer/)
})
test('checks totals, split quantities, ranges, counts, units and optional additions', () => {
  assert.deepEqual(
    review(
      ['1½ TL Zimt', '300–400 ml Wasser', '3 Eier'],
      '¾ TL Zimt, 150 ml Wasser und ein Ei mischen.',
      '¾ TL Zimt, 150–250 ml Wasser und 2 Eier zugeben.'
    ),
    []
  )
  assert.deepEqual(review(['1 EL Fischsauce'], '2 TL Fischsauce einrühren.', '1 TL Fischsauce zugeben.'), [])
  for (const text of [
    '20 g Butter',
    '200 ml Butter',
    '120 g Butter und 70 g Butter',
    '200 g Butter und 200 g Butter'
  ]) {
    assert.match(review(['200 g Butter'], text).join(), /Mengen prüfen/)
  }
  assert.match(review(['2 Eier'], '3 Eier trennen.').join(), /Eier/)
})
test('checks both the measured supply and the first portion', () => {
  const items = ['600 ml Gemüsebrühe', 'n.B. Gemüsebrühe (zum Verdünnen)']
  const paragraphs = [
    'Von den 600 ml Gemüsebrühe zunächst 2 EL zugeben.',
    'Restliche Brühe angießen.',
    'Mit zusätzlicher Brühe verdünnen.'
  ]
  assert.deepEqual(review(items, ...paragraphs), [])
  const parts = linkIngredients([{ paragraphs }], [{ items }])[0]
    .paragraphs.flat()
    .filter((m) => m.name)
  assert.deepEqual(
    parts.map((m) => m.amount),
    ['2 EL', 'Rest', '']
  )
  assert.match(
    review(['600 ml Gemüsebrühe'], 'Von den 500 ml Gemüsebrühe zunächst 2 EL zugeben.').join(),
    /Mengen prüfen/
  )
  assert.match(
    review(['600 ml Gemüsebrühe'], 'Von den 600 ml Gemüsebrühe zunächst 800 ml zugeben.').join(),
    /Mengen prüfen/
  )
})
test('equal portions still require each use and repeated ingredients stay distinct', () => {
  const rows = ['1 Ei', '1 Ei (zum Bestreichen)']
  assert.equal(review(rows, 'Ein Ei verquirlen.').length, 1)
  assert.deepEqual(review(rows, 'Ein Ei verquirlen.', 'Mit Ei bestreichen.'), [])
  assert.deepEqual(
    review(
      ['200 g Vollmilch', '2 EL Milch'],
      '180 g Milch einarbeiten.',
      '20 g Milch zugeben.',
      'Mit 2 EL Milch bestreichen.'
    ),
    []
  )
})
test('only accepts a combined amount that matches both components', () => {
  const ingredients = [{ items: ['Salz'] }, { items: ['20 g Mandeln'] }, { items: ['50 g Mandeln'] }]
  const check = (amount) =>
    reviewIngredients(
      {},
      {
        ingredients,
        preparation: [
          { paragraphs: [`Salz und ${amount} g Mandeln rösten.`] },
          { paragraphs: ['20 g Mandeln hacken.'] },
          { paragraphs: ['50 g Mandeln mahlen.'] }
        ]
      }
    )
  assert.deepEqual(check(70), [])
  assert.match(check(80).join(), /80 g Mandeln/)
})
