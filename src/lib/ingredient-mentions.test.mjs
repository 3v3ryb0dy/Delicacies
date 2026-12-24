import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readRecipes } from '../../scripts/lib/recipes.mjs'
import { parseRecipeBody } from './recipe-body.ts'
import { linkIngredients } from './ingredient-mentions.ts'

function mentions(items, ...paragraphs) {
  return linkIngredients([{ paragraphs }], [{ items }])[0]
    .paragraphs.flat()
    .filter((x) => x.name)
}

test('German aliases, whole words, decimal ranges and unmeasured seasonings', () => {
  const parts = mentions(
    ['200 g griechischer Joghurt (10 %)', '½–1 TL Honig', 'Salz, Pfeffer', '1,5 l Gemüsebrühe', '1 Knoblauchzehe'],
    'Knoblauchpulver mit Joghurt, Honig, Salz, Pfeffer und Brühe verrühren.'
  )
  assert.deepEqual(
    parts.map((m) => [m.text, m.amount]),
    [
      ['Joghurt', '200 g'],
      ['Honig', '½–1 TL'],
      ['Brühe', '1,5 l']
    ]
  )
})
test('unmeasured salt and pepper stay plain while other spices and measured seasoning remain linked', () => {
  for (const items of [
    ['Salz, weißer Pfeffer'],
    ['Salz, schwarzer Pfeffer'],
    ['Salz und Pfeffer'],
    ['Salz', 'Pfeffer']
  ]) {
    assert.deepEqual(mentions(items, 'Mit Salz und weißem Pfeffer abschmecken.'), [])
    assert.deepEqual(mentions(items, 'Salzen und pfeffern.'), [])
  }
  assert.deepEqual(mentions(['weißer Pfeffer'], 'Zum Würzen eignet sich weißer Pfeffer.'), [])
  assert.deepEqual(
    mentions(
      ['½ TL Salz', '1 Prise weißer Pfeffer', 'Cayennepfeffer'],
      'Salz, weißen Pfeffer und Cayennepfeffer mischen.'
    ).map((m) => [m.text, m.amount]),
    [
      ['Salz', '½ TL'],
      ['Pfeffer', '1 Prise'],
      ['Cayennepfeffer', '']
    ]
  )
})
test('divided and ambiguous quantities never default to a full amount', () => {
  const butter = mentions(
    ['70 g Butter (40 g zum Braten, 30 g zum Schluss)'],
    '40 g Butter schmelzen.',
    'Die restlichen 30 g kalte Butter einrühren.'
  )
  assert.deepEqual(
    butter.map((m) => m.amount),
    ['40 g', '30 g']
  )
  assert.equal(mentions(['40 g Butter', '30 g Butter'], 'Butter schmelzen.').length, 0)
  assert.deepEqual(
    mentions(['350 ml Wasser'], 'Reis mit Wasser waschen.', 'Mit 350 ml Wasser garen.').map((m) => m.amount),
    ['350 ml']
  )
  assert.equal(mentions(['400 ml Kokosmilch'], 'Von den 400 ml Kokosmilch etwas abnehmen.')[0].prefix, '')
})
test('same name in multiple components resolves locally', () => {
  const groups = linkIngredients(
    [{ paragraphs: ['Butter schmelzen.'] }, { paragraphs: ['Butter unterheben.'] }],
    [{ items: ['40 g Butter'] }, { items: ['20 g Butter'] }]
  )
  assert.deepEqual(
    groups.map((g) => g.paragraphs[0][0].amount),
    ['40 g', '20 g']
  )
})
test('preserves the full source for print and fallback in both methods across the cookbook', async () => {
  for (const r of await readRecipes(fileURLToPath(new URL('../../recipes/', import.meta.url)))) {
    const body = parseRecipeBody(r.body)
    for (const groups of [body.preparation, body.thermomixPreparation]) {
      const result = linkIngredients(groups, body.ingredients)
      result.forEach((g, i) =>
        assert.deepEqual(
          g.paragraphs.map((p) => p.map((m) => (m.prefix ?? '') + m.text).join('')),
          groups[i].paragraphs,
          r.slug
        )
      )
    }
  }
})

test('keeps yields and unrelated words outside the ingredient mapping', () => {
  const results = mentions(
    ['1 Ei', '250 g Kichererbsen'],
    'Ein Sieb bereitstellen. Ei trennen. 250 g Kichererbsen einweichen. Es sollten etwa 600 g gekochte Kichererbsen übrig bleiben.'
  )
  assert.deepEqual(
    results.map((m) => m.text),
    ['Ei', 'Kichererbsen']
  )
})

test('links explicit amounts during assembly but does not guess another component’s quantities', () => {
  const result = linkIngredients(
    [{ paragraphs: ['Nüsse rösten.'] }, { paragraphs: ['Mit Nüssen bestreuen. 20 g Nüsse unterheben.'] }],
    [{ items: ['100 g Nüsse'] }, { items: ['1 Ei'] }]
  )
  assert.deepEqual(
    result[1].paragraphs
      .flat()
      .filter((x) => x.name)
      .map((x) => x.amount),
    ['20 g']
  )
})
