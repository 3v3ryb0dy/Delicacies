import { resolveIngredients } from '../../src/lib/ingredient-mentions.ts'

const fractions = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }
function value(text) {
  const fraction = fractions[text.at(-1)]
  return fraction ? Number(text.slice(0, -1)) + fraction : Number(text.replace(',', '.'))
}

// Compare ranges in the same dimension. Never infer weight from volume.
function measure(amount) {
  const [numbers, ...words] = amount.replace(/^ca\. /, '').split(' ')
  const unit = words.join(' ')
  const [base, factor] = { kg: ['g', 1000], l: ['ml', 1000], EL: ['ml', 15], TL: ['ml', 5] }[unit] ?? [unit, 1]
  const [low, high = low] = numbers.split('–').map(value)
  return { base, low: low * factor, high: high * factor }
}

function agrees(amount, parts) {
  if (parts.length === 1 && amount === parts[0]) return true
  if (!amount) return false
  const total = measure(amount)
  const quantities = parts.map(measure)
  if (quantities.some((p) => p.base !== total.base)) return false
  const sum = quantities.reduce((s, p) => s + p.high, 0)
  const minimum = quantities.reduce((s, p) => s + p.low, 0)
  // Optional later additions can extend the first amount to the upper bound.
  return (
    Math.abs(total.high - sum) < 1e-8 &&
    (Math.abs(total.low - minimum) < 1e-8 || (parts.length > 1 && total.low === quantities[0].low))
  )
}

function checkAmounts({ amount, uses, item }, slug, servings) {
  const stated = uses.filter((u) => u.stated)
  if (!stated.length) return true
  for (const use of stated.filter((u) => u.total)) {
    if (use.total !== amount) return false
    const part = measure(use.amount),
      total = measure(amount)
    if (part.base !== total.base) {
      // The recipe takes a spoonful from weighed butter, then adds the remainder.
      return (
        slug === 'orangen-ahorn-sauce-mit-whisky' &&
        amount === '75 g' &&
        item === '75 g Butter (kalt)' &&
        stated.length === 1 &&
        use.amount === '1 EL' &&
        uses.some((u) => u.amount === 'Rest')
      )
    }
    if (part.high > total.high) return false
  }
  const parts = stated.map((u) => u.amount)
  if (stated.length === 1 && stated[0].total) return true
  if (agrees(amount, parts)) return true
  // Different purchase and preparation units, pinned to the stated yield.
  if (slug === 'knoblauchsuppe-mit-parmesan' && item === '4 Knoblauchknollen (ca. 44 Zehen)') return agrees('44', parts)
  if (slug === 'pavlova-roulade' && item === '5 große Pfirsiche (reif, ca. 600 g Fruchtfleisch)')
    return parts.join() === '500 g' && uses.some((u) => u.amount === 'Rest')
  if (slug === 'zwiebelsuppe' && servings === 'ca. 6 Portionen' && item.startsWith('6–12 Scheiben Baguette '))
    return parts.join() === '1–2 Scheiben'
  // Alternative fruit and butter reserved for later are each counted once.
  if (slug === 'haehnchen-mit-kardamomreis' && item.includes('(alt. Korinthen)'))
    return parts.length === 2 && parts.every((p) => p === amount)
  if (slug === 'pfifferlingscremesuppe' && item.startsWith('50 g Butter ')) return parts.join() === '20 g,30 g,20 g'
  return false
}

// Only scan plain spans. A matched ingredient (including a hidden quantity)
// interrupts the pattern, so a preceding measure cannot leak to the next noun.
const addition =
  /[\d¼½¾⅓⅔⅛,–]+ (?:kg|g|ml|l|EL|TL|Prisen?|Bund|Zweige?) (?:(?:[a-zäöüß]+(?:e|en|er|es|em),?|fein|grob|frisch) ){0,4}([A-ZÄÖÜ][\p{L}-]+)/gu

export function reviewIngredients(recipe, body) {
  if (recipe.preparationPending) return []
  const issues = []
  for (const [method, groups] of [
    ['Zubereitung', body.preparation],
    ['Thermomix', body.thermomixPreparation]
  ]) {
    if (!groups?.length) continue
    const { components, linked, unresolved } = resolveIngredients(groups, body.ingredients)
    const entries = components.flat()
    const known = new Set(entries.flatMap((e) => e.names))
    const instructions = groups.flatMap((g) => g.paragraphs).join(' ')
    for (const word of new Set(
      instructions.match(
        /(?<![\p{L}-])(?:Salz|Pfeffer|Zucker|Butter|Mehl|Milch|Zimt|Honig|Knoblauch|Olivenöl|Senf|Sojasauce|Sesam)(?![\p{L}-])/gu
      )
    )) {
      if (!known.has(word)) issues.push(`${method}: „${word}“ fehlt in der Zutatenliste`)
    }
    components.forEach((rows, i) => {
      const where = [method, body.ingredients[i].title].filter(Boolean).join(' / ')
      for (const row of rows) {
        if (!row.uses.length) issues.push(`${where}: keine Zuordnung für „${row.name}“ aus „${row.item}“`)
        else if (!checkAmounts(row, recipe.slug, recipe.servings))
          issues.push(`${where}: Mengen prüfen für „${row.item}“ → ${row.uses.map((u) => u.amount).join(' + ')}`)
      }
    })
    for (const { word, amount } of unresolved) {
      const combined = entries.filter((e) => e.name === word).map((e) => e.amount)
      if (combined.length > 1 && agrees(amount, combined)) continue
      issues.push(`${method}: keine eindeutige Zuordnung für „${amount} ${word}“`)
    }
    for (const group of linked)
      for (const paragraph of group.paragraphs) {
        const plain = paragraph.map((m) => (m.name ? '#' : m.text)).join('')
        for (const match of plain.matchAll(addition)) {
          const after = plain.slice(match.index + match[0].length)
          if (/^ (?:übrig bleiben|ergeben)\b/.test(after)) continue
          if (entries.some((e) => e.item.includes(match[1]))) continue
          if (['Gesamtwasser', 'Sauce'].includes(match[1])) continue
          issues.push(`${method}: „${match[0]}“ ohne passende Zutat`)
        }
      }
  }
  return issues
}
