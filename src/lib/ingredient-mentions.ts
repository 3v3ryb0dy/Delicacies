import type { IngredientGroup, PreparationGroup } from './recipe-body.ts'

// Only aliases of ingredients present in this component can match.
const aliases: Record<string, string[]> = {
  'Weizenmehl Type 405': ['Mehl', 'Weizenmehl'],
  'Shiitake und Shimeji': ['Pilze'],
  'Thunfischloin am Stück': ['Thunfisch'],
  'Rinderschulter, Rindernacken oder ausgelöste Short Ribs': ['Rindfleisch'],
  'Limetten- oder Zitronenabrieb': ['Zitrusabrieb'],
  'Weiß- oder Sauerteigbrot': ['Brot'],
  'Romana-Salatherzen oder etwas Blattsalat': ['Salat'],
  'Brat- und Fleischsaft vom Rind': ['Fleischsaft'],
  Brotscheiben: ['Brot'],
  Kräuter: ['Kräutern'],
  Eier: ['Ei'],
  Salz: ['salzen', 'Salzen'],
  Pfeffer: ['pfeffern'],
  Fett: ['einfetten'],
  Austernpilze: ['Pilze'],
  'Mineralwasser mit Kohlensäure': ['Mineralwasser'],
  Kürbis: ['Kürbisstücke'],
  'Frischkäse natur': ['Frischkäse'],
  'Bio-Zitronenschale': ['Zitronenschale'],
  'Granny-Smith-Apfel': ['Apfelwürfel'],
  'Bio-Orangen': ['Orangen'],
  Orangenlikör: ['Grand Marnier'],
  'Gouda oder Emmentaler': ['Käse'],
  'Weißbrot oder Toastbrot': ['Brot'],
  Halbweißbrot: ['Brot'],
  Knollensellerie: ['Sellerie'],
  Roggenbrot: ['Roggenbrotscheiben'],
  Thymianblättchen: ['Thymian'],
  'Rotweinessig oder Sherryessig': ['Essig'],
  'Rotweinessig oder Weißweinessig': ['Essig'],
  'Apfelessig oder Weißweinessig': ['Essig'],
  'Apfel- oder Weißweinessig': ['Essig'],
  Kardamomkapseln: ['Kardamom'],
  Gewürznelken: ['Nelken'],
  Zimtstange: ['Zimt'],
  Eigelb: ['Eigelbe'],
  'Kabocha oder geschälter Butternut': ['Kürbis'],
  'Thai-Currypaste': ['Currypaste'],
  'Thai-Chilis': ['Chilis'],
  Knoblauchknollen: ['Knoblauchzehen', 'Knoblauch'],
  'Schweineschmalz oder Butterschmalz': ['Schmalz'],
  Granatapfel: ['Granatapfelkerne'],
  'Bio-Zitrone': ['Zitronenabrieb'],
  Blattsalat: ['Salat'],
  Kirschtomaten: ['Tomaten'],
  Chilischote: ['Chili'],
  Wasser: ['Wassers'],
  Baguette: ['Baguettescheiben'],
  Zitronengras: ['Zitronengrases'],
  Thymianzweige: ['Thymian'],
  Knoblauchzehe: ['Knoblauch'],
  Knoblauchzehen: ['Knoblauch'],
  Weizenmehl: ['Mehl'],
  Schlagsahne: ['Sahne'],
  Vollmilch: ['Milch'],
  Naturjoghurt: ['Joghurt'],
  Magerquark: ['Quark'],
  Trockenhefe: ['Hefe'],
  Frischhefe: ['Hefe'],
  Tomatenketchup: ['Ketchup'],
  Kartoffeln: ['Kartoffelscheiben'],
  Salatkartoffeln: ['Kartoffeln'],
  Gewürzgurken: ['Gurken'],
  Sauerkirschen: ['Kirschen'],
  Brokkoli: ['Brokkoliröschen'],
  Spitzpaprika: ['Paprika'],
  Paprikaschoten: ['Paprika'],
  Hähnchenbrustfilet: ['Hähnchenbrustfilets', 'Hähnchen'],
  Hähnchenbrustfilets: ['Hähnchen', 'Hähnchenbrüste'],
  Hähnchenbrust: ['Hähnchen'],
  Hähnchenschenkel: ['Hähnchen'],
  Hähnchenoberkeulenfleisch: ['Hähnchen'],
  Hähnchenschenkelfleisch: ['Hähnchen'],
  Hähnchenflügel: ['Wings'],
  Lachsfilets: ['Lachs'],
  Lachsfilet: ['Lachs'],
  Rinderschulter: ['Fleisch', 'Rindfleisch'],
  Ochsenbäckchen: ['Bäckchen'],
  Champignons: ['Pilze'],
  Pistazienkerne: ['Pistazien'],
  Mandelblättchen: ['Mandeln'],
  Korianderblätter: ['Koriander'],
  Rosmarin: ['Rosmarinnadeln'],
  Thymian: ['Thymianblättchen'],
  Chilischoten: ['Chili'],
  Vanillepaste: ['Vanille'],
  Basmatireis: ['Reis'],
  Sushireis: ['Reis'],
  Gemüsebrühe: ['Brühe'],
  Hühnerbrühe: ['Brühe'],
  Rinderbrühe: ['Brühe'],
  Pflanzenöl: ['Öl'],
  Sonnenblumenöl: ['Öl'],
  'Dijon-Senf': ['Senf'],
  'Gemüse- oder Geflügelfond': ['Fond'],
  'Carnaroli- oder Arborio-Reis': ['Reis'],
  'Butternut-Kürbis': ['Kürbis'],
  'Makrut-Limettenblätter': ['Limettenblätter'],
  'Urad-Linsen': ['Linsen']
}

const number = /[\d¼½¾⅓⅔⅛]+(?:,\d+)?(?:–[\d¼½¾⅓⅔⅛]+)?/.source
const unit =
  /(?:kg|g|ml|l|cm|EL|TL|Pck\.|Päckchen|Prisen?|Tassen?|Bund|Dose[n]?|Glas|Gläser|Flasche|Handvoll|Stangen?|Stängel|Scheiben|Stück|Würfel|Zweige?|Spritzer)/
    .source
const measure = '(?:(?:kleine[rn]?|dünne|gestrichener) )?' + unit
const quantity = new RegExp('^(?:ca\\. )?' + number + '(?: ' + measure + ')? ')
const explicit = new RegExp(
  '(?<![\\p{L}\\d])((?:[Cc]a\\. )?' +
    number +
    ' ' +
    measure +
    ') ((?:(?:[a-zäöüß]+(?:e|en|er|es|em),?|und|grob|fein|frisch) ){0,4})$',
  'u'
)
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

type Use = { word: string; amount: string; stated?: string; total?: string }
type Ingredient = { item: string; uses: Use[]; name: string; amount: string; names: string[] }
export type Mention = { text: string; name?: string; amount?: string; prefix?: string }

function ingredients(group: IngredientGroup) {
  return group.items.flatMap((item) => {
    const clean = item
      .replace(/^n\.B\. /, '')
      .replace(/ \([^)]*\)/g, '')
      .trim()
    const amount = clean.match(quantity)?.[0] ?? ''
    const label = clean.slice(amount.length)
    return (amount ? [label] : label.split(/, |(?<!-) und /)).map((part) => {
      const noun = part
        .replace(/^(?:[a-zäöüß]+ )+/u, '')
        .replace(/ (?:zum|für|nach Wahl).*$/, '')
        .replace(/^(?:Zweige|Blätter) /, '')
      // Preserve qualifiers that distinguish e.g. light and dark soy sauce.
      const name = /^(?:weißer|weiße|brauner|helle|dunkle|saure|passierte|rosa|getrocknete) /.test(part) ? part : noun
      const names = [name, noun, ...(aliases[noun] ?? [])]
      if (/^Zitronen?$/.test(noun) && item.includes('Schale')) names.push('Zitronenschale', 'Zitronenabrieb')
      if (item.includes('(alt. Korinthen)')) names.push('Korinthen')
      if (part.includes('grober brauner Zucker') || /\(alt\. (?:\d+ g )?(?:brauner|weißer) Zucker\)/.test(item))
        names.push('Zucker')
      if (noun === 'Zitrone' && item.includes('Abrieb')) names.push('Zitronenabrieb')
      if (noun.includes(' oder ')) names.push(...(aliases[noun.split(' oder ')[0]] ?? []))
      if (name.includes(' oder ') && !name.includes('- oder ')) {
        const [first, other] = name.split(' oder ')
        names.push(first)
        if (!quantity.test(other)) names.push(other.replace(/^[a-zäöüß]+ /, ''))
      }
      if (name === 'Zitrone' && item.includes('(Saft)')) names.push('Zitronensaft')

      if (/^(?:Apfel|Zitrone|Orange|Zwiebel|Schalotte|Karotte|Tomate|Kartoffel|Ei)$/.test(name)) {
        names.push(name === 'Apfel' ? 'Äpfel' : name === 'Ei' ? 'Eier' : name + 'n')
      }
      for (const word of [...names]) {
        if (/(?:er|e|el)$/.test(word)) names.push(word + 'n')
      }
      return { item, uses: [] as Use[], name, amount: amount.trim(), names }
    })
  })
}

function chooseEntry(candidates: Ingredient[], amount: string | undefined, modifier: string, before: string) {
  if (candidates.length === 1) return candidates[0]
  const unmeasured = candidates.filter((c) => !c.amount)
  if (
    !amount &&
    unmeasured.length === 1 &&
    (/(?:[Ee]twas|zusätzlicher?|zusätzlichem|schluckweise) (?:heißer )?$/.test(before) ||
      (/(?:mit |in )$/.test(before) && candidates.some((c) => c.amount && c.uses.length)))
  )
    return unmeasured[0]
  const required = candidates.filter((c) => c.amount && !c.item.startsWith('n.B.'))
  const measured =
    required.length && !/(?:[Ww]unsch|[Bb]elieben)[^.]*$/.test(before) ? required : candidates.filter((c) => c.amount)
  const exact = measured.filter((c) => c.amount === amount)
  const sameUnit = measured.filter((c) => amount && c.amount.split(' ').at(-1) === amount.split(' ').at(-1))
  const options = exact.length ? exact : sameUnit.length ? sameUnit : measured
  if (options.length === 1) return options[0]
  const stem = modifier.split(/[, ]/)[0].replace(/(?:en|er|es|em|e)$/, '')
  if (stem) {
    const qualified = options.filter((c) => c.name.startsWith(stem) || c.item.includes('(' + stem))
    if (qualified.length === 1) return qualified[0]
  }
  // Identical portions (e.g. dough and egg wash) follow the list order.
  if (options.length && options.every((c) => c.amount === options[0].amount && c.name === options[0].name))
    return options.find((c) => !c.uses.length)
  return undefined
}

// Shorten only the label. Matching and quantity checks still use the full ingredient.
function sheetName(entry: Ingredient | undefined, word: string, counted: boolean, ambiguous: boolean) {
  if (!entry) return word === 'Wassers' ? 'Wasser' : word
  const { name, amount } = entry
  if (name === 'Pfefferkörner' || name === 'Pfefferbeeren') {
    return entry.item.match(/(?:schwarze|grüne|rote) (?:Pfefferkörner|Pfefferbeeren)/u)?.[0] ?? name
  }
  if (counted) return word === name + 'n' ? name : word
  if (word === 'Korinthen') return word
  if (ambiguous) return name
  const [first, alternative] = name.split(' oder ')
  if (!alternative) return name
  // Different measures belong to their respective alternatives (e.g. dry vs fresh yeast).
  if (quantity.test(alternative) || /^(?:mindestens|höchstens) /.test(alternative)) return name
  // A piece count needs its countable noun, even when the prose just says “Salat”.
  if (amount && !amount.includes(' ') && alternative.startsWith('etwas ')) return first
  if (word.includes(' oder ')) return aliases[name]?.[0] ?? name
  if (word === first + 'n') return first
  return word
}

function annotate(
  group: PreparationGroup,
  entries: Ingredient[],
  all: Ingredient[],
  previous: Ingredient[],
  unresolved: { word: string; amount: string }[]
) {
  const lookup = new Map<string, Ingredient[]>()
  for (const entry of entries) {
    for (const word of new Set(entry.names)) {
      if (!word) continue
      const candidates = lookup.get(word) ?? []
      candidates.push(entry)
      lookup.set(word, candidates)
    }
  }
  // Assembly may use an explicit quantity or a unique unused garnish from another component.
  for (const entry of all) {
    for (const word of entry.names) if (word && !lookup.has(word)) lookup.set(word, [])
  }
  if (!lookup.size) return group.paragraphs.map((text): Mention[] => [{ text }])
  const words = [...lookup.keys()].sort((a, b) => b.length - a.length).map(escape)
  const pattern = new RegExp('(?<![\\p{L}\\p{N}-])(' + words.join('|') + ')(?![\\p{L}\\p{N}-])', 'gu')

  const allText = group.paragraphs.join('\n')
  // Do not assign cooking water to washing or soaking earlier in the recipe.
  const measuredWater = /\d+ (?:g|ml|l) (?:[a-zäöüß]+,? ){0,2}Wasser/u.test(allText)
  return group.paragraphs.map((paragraph) => {
    const parts: Mention[] = []
    let cursor = 0
    for (const match of paragraph.matchAll(pattern)) {
      const before = paragraph.slice(cursor, match.index)
      const after = paragraph.slice(match.index + match[0].length)
      // A cooked yield is not another addition.
      if (/^ (?:übrig bleiben|ergeben)\b/.test(after)) continue
      let candidates = lookup.get(match[1])!
      const exact = explicit.exec(before)
      const local = exact?.[1].replace(/^Ca/, 'ca')
      if (!candidates.length) {
        const elsewhere = all.filter((c) => c.names.includes(match[1]))
        candidates = elsewhere.filter((c) =>
          local ? c.amount === local : elsewhere.length === 1 && previous.includes(c) && !c.amount && !c.uses.length
        )
      }
      const entry = chooseEntry(candidates, local, exact?.[2] ?? '', paragraph.slice(0, match.index))
      const remainder = /(?:[Rr]estliche|[Üü]brige)[nrms]? (?:kalte |heißen )?$/.test(before)
      if (!local && match[1] === 'Wasser' && measuredWater && entry?.amount && !remainder) continue
      if (!local && /(?:[Nn]euen |[Zz]wei Drittel der gebratenen )$/.test(before)) continue
      if (!local && /(?:ohne |nicht |keine )$/.test(before)) continue

      if (!entry && !local) continue
      // Only a new addition or a stated remainder reopens an already used ingredient.
      const count =
        before.match(/(?:^| )([0-9]+) $/)?.[1] ?? (match[1] === 'Ei' && /[Ee]in $/.test(before) ? '1' : undefined)
      const counted = Boolean(count && !local)
      const word = match[1]
      // Optional alternatives can be used in different paragraphs of the same method.
      const newAlternative =
        entry &&
        !entry.amount &&
        entry.name.includes(' oder ') &&
        entry.name.split(' oder ').includes(word) &&
        !entry.uses.some((use) => use.word === word)
      if (
        !local &&
        entry &&
        entry.uses.length &&
        !remainder &&
        !counted &&
        !newAlternative &&
        !/^ (?:und [^.!?]+ )?(?:unterrühren|unterheben|hinzufügen|zugeben)\b/.test(after)
      )
        continue
      if (
        !local &&
        !remainder &&
        /(?:restlich\w*|übrig\w*|zusätzlich\w*|etwas|wenig|mehr|weiter\w*) $/u.test(before) &&
        entry?.amount &&
        entry.uses.length
      )
        continue
      if (!local && entry && entry.uses.length && /(?:[Zz]urückgelegte|[Gg]eschälten|Schluck) $/.test(before)) continue

      const portion =
        local && /[Vv]on(?: den)? $/.test(before.slice(0, exact!.index))
          ? after.match(/^ (?:zunächst |etwa )?([\d¼½¾]+ (?:ml|EL|TL|g)) /)?.[1]
          : undefined
      const amount = portion ?? local ?? count ?? (remainder ? 'Rest' : (entry?.amount ?? ''))
      if (entry) entry.uses.push({ word, amount, stated: local ?? count, total: portion ? local : undefined })
      else unresolved.push({ word: match[1], amount })
      // Keep seasoning in the editorial audit, but leave it as plain text in the recipe.
      if (!amount && /^(?:Salz|Pfeffer|weißer Pfeffer|[Ss]alzen|pfeffern)$/.test(match[1])) continue
      const name = sheetName(entry, word, counted, candidates.length > 1)
      const detail = exact?.[2].trim()
      const qualifier =
        detail && /^(?:zarte|kernige|edelsüßes|rosenscharfes)$/.test(detail)
          ? detail
          : detail && /^(?:weichen|gereiften|weißen|groben)(?:,|$)/.test(detail)
            ? detail.split(',')[0].replace(/en$/, 'er')
            : ''
      const display = qualifier && !name.startsWith(qualifier + ' ') ? qualifier + ' ' + name : name
      // Hide only redundant measures. Keep counts, divided quantities and grammatical context intact.
      const prefix =
        exact &&
        !exact[2] &&
        local === entry?.amount &&
        /^([\d¼½¾⅓⅔⅛,–]+) (g|kg|ml|l|TL|EL)$/.test(amount) &&
        !/(?:[Vv]on(?: den)?|[Jj]e|bis zu|insgesamt|zunächst|noch|restlichen|übrigen|weitere|mindestens|etwa|rund) $/.test(
          before.slice(0, exact.index)
        ) &&
        !/^(?: abmessen| abwiegen| bereitstellen| davon| für | oder \d)/.test(after)
          ? exact[0]
          : ''
      const plain = before.slice(0, before.length - prefix.length)
      if (plain) parts.push({ text: plain })
      parts.push({ text: match[0], name: display, amount, prefix })
      cursor = match.index + match[0].length
    }
    if (cursor < paragraph.length) parts.push({ text: paragraph.slice(cursor) })
    return parts
  })
}

export function resolveIngredients(groups: PreparationGroup[], lists: IngredientGroup[]) {
  const components = lists.map(ingredients)
  const all = components.flat()
  const unresolved: { word: string; amount: string }[] = []
  const linked = groups.map((group, i) => ({
    ...group,
    paragraphs: annotate(group, components[i] ?? [], all, components.slice(0, i).flat(), unresolved)
  }))
  return { linked, components, unresolved }
}

export function linkIngredients(groups: PreparationGroup[], lists: IngredientGroup[]) {
  return resolveIngredients(groups, lists).linked
}
