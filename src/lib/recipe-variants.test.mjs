import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseRecipeBody } from './recipe-body.ts'
import { recipeVariants, initRecipeVariants } from './recipe-variants.ts'
import { linkIngredients } from './ingredient-mentions.ts'
import { reviewIngredients } from '../../scripts/lib/ingredient-review.mjs'

const body = parseRecipeBody(`## Zutaten
### [Rind] Steak
- 1 EL Öl
### [Hähnchen] Keulen
- 2 EL Öl
### Beilage
- 200 g Reis
## Zubereitung
### [Rind] Steak
> Öl erhitzen.
### [Hähnchen] Keulen
> Öl erhitzen.
### Beilage
> 200 g Reis kochen.`)

test('variant ingredients are isolated for the sheet and amount checks, shared groups stay in order', () => {
  const variants = recipeVariants(body)
  assert.deepEqual(
    variants.map((v) => v.label),
    ['Rind', 'Hähnchen']
  )
  for (const [index, variant] of variants.entries()) {
    const b = variant.body
    assert.deepEqual(
      b.ingredients.map((g) => g.title),
      [index ? 'Keulen' : 'Steak', 'Beilage']
    )
    const groups = linkIngredients(b.preparation, b.ingredients)
    assert.equal(groups[0].paragraphs[0][0].amount, index + 1 + ' EL')
    assert.deepEqual(reviewIngredients({}, b), [])
  }
  const wrong = structuredClone(variants[1].body)
  wrong.preparation[0].paragraphs = ['1 EL Öl erhitzen.']
  assert.ok(reviewIngredients({}, wrong).length)
  assert.equal(body.ingredients.length, 3)
  assert.throws(() => recipeVariants({ ...body, ingredients: body.ingredients.slice(1) }))
  assert.throws(() => recipeVariants({ ...body, thermomixPreparation: body.preparation }))
})

test('links, selection and restoration update every variant panel together', () => {
  const labels = ['Rind', 'Hähnchen', 'Schwein']
  const buttons = labels.map((label, i) => ({
    dataset: { variantButton: label },
    value: ['rind', 'huhn', 'schwein'][i],
    setAttribute(key, value) {
      this[key] = value
    },
    addEventListener(key, fn) {
      this[key] = fn
    }
  }))
  const panels = labels.flatMap((variant) => Array.from({ length: 4 }, () => ({ dataset: { variant } })))
  const selector = { hidden: true }
  const root = {
    querySelector: () => selector,
    querySelectorAll: (key) => (key === '[data-variant-button]' ? buttons : panels)
  }
  const win = {
    location: { href: 'https://example.org/?variante=huhn#zutaten' },
    history: {
      replaceState(_state, _title, url) {
        win.location.href = url.href
      }
    },
    addEventListener(key, fn) {
      this[key] = fn
    }
  }
  initRecipeVariants(root, win)
  function check(label) {
    assert.deepEqual(
      panels.filter((p) => !p.hidden).map((p) => p.dataset.variant),
      Array(4).fill(label)
    )
    assert.deepEqual(
      buttons.filter((b) => b['aria-pressed'] === 'true').map((b) => b.dataset.variantButton),
      [label]
    )
  }
  assert.equal(selector.hidden, false)
  check('Hähnchen')
  buttons[2].click()
  check('Schwein')
  assert.match(win.location.href, /variante=schwein#zutaten/)
  buttons[0].click()
  assert.equal(win.location.href, 'https://example.org/#zutaten')
  win.location.href = 'https://example.org/?variante=unknown'
  win.pageshow()
  check('Rind')
})
