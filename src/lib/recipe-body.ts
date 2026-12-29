export type IngredientGroup = {
  title?: string
  items: string[]
  titleRecipeId?: string
  alternative?: { text: string; recipeId: string }
  itemLinks?: Record<number, PairingSegment[]>
}

export type PreparationGroup = {
  title?: string
  paragraphs: string[]
}

export type ParsedRecipeBody = {
  tips: string[]
  ingredients: IngredientGroup[]
  preparation: PreparationGroup[]
  thermomixPreparation: PreparationGroup[]
  /** Lines such as "Passende Beilagen: ..." that pair the dish with other recipes. */
  pairings: string[]
  /** Anything the parser could not place, kept so no text is ever lost. */
  notes: string[]
}

type Section = 'tips' | 'ingredients' | 'preparation' | 'thermomixPreparation' | 'unknown'

const sectionHeadings: Record<string, Section> = {
  tipp: 'tips',
  zutaten: 'ingredients',
  zubereitung: 'preparation',
  'zubereitung (thermomix)': 'thermomixPreparation'
}

const pairingPattern = /^(?:Passendes?|Passt (?:zu|dazu):?)\s+\S/

export type PairingSegment = { text: string; recipeId?: string }

/** Only explicit links to sibling recipe files are interpreted; other text stays literal. */
export function parsePairingLinks(
  text: string,
  recipeIds: ReadonlySet<string>,
  sourceRecipe: string
): PairingSegment[] {
  const segments = recipeLinks(text)
  for (const { recipeId } of segments) {
    if (recipeId && !recipeIds.has(recipeId)) {
      throw new Error(`Recipe "${sourceRecipe}.md" links to missing recipe "${recipeId}.md" in "Passt dazu".`)
    }
  }
  return segments
}

function recipeLinks(text: string): PairingSegment[] {
  const segments: PairingSegment[] = []
  let cursor = 0

  for (const match of text.matchAll(/\[([^\[\]\n]+)\]\((?:\.\/)?([a-z0-9_-]+)\.md\)/g)) {
    const [link, label, recipeId] = match
    if (match.index > cursor) segments.push({ text: text.slice(cursor, match.index) })
    segments.push({ text: label, recipeId })
    cursor = match.index + link.length
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor) })
  return segments
}

/**
 * Recipes are markdown with a fixed shape:
 *
 *   ## Zutaten
 *   ### Teig
 *   - 200 g Mehl
 *
 *   ## Zubereitung
 *   ### Teig
 *   > Aus Mehl, Wasser, Öl und Salz einen Teig herstellen.
 *
 * Preparation deliberately stays prose rather than a numbered list, so each
 * blank line ends a paragraph. Soft wraps become spaces; explicit Markdown
 * hard breaks become newlines within a preparation paragraph.
 */
export function parseRecipeBody(markdown: string): ParsedRecipeBody {
  const tips: string[] = []
  const ingredients: IngredientGroup[] = []
  const preparation: PreparationGroup[] = []
  const thermomixPreparation: PreparationGroup[] = []
  const pairings: string[] = []
  const notes: string[] = []

  let section: Section = 'unknown'
  let ingredientGroup: IngredientGroup | undefined
  let preparationGroup: PreparationGroup | undefined
  let buffer: string[] = []

  const currentIngredientGroup = () => {
    if (!ingredientGroup) {
      ingredientGroup = { items: [] }
      ingredients.push(ingredientGroup)
    }
    return ingredientGroup
  }

  const currentPreparationGroup = () => {
    if (!preparationGroup) {
      preparationGroup = { paragraphs: [] }
      ;(section === 'thermomixPreparation' ? thermomixPreparation : preparation).push(preparationGroup)
    }
    return preparationGroup
  }

  const flushParagraph = () => {
    const text = buffer
      .map((line, index) => {
        const continues = index < buffer.length - 1
        const backslashes = /\\+$/.exec(line)?.[0].length ?? 0
        const backslashBreak = backslashes % 2 === 1
        const hardBreak = continues && (backslashBreak || / {2,}$/.test(line))
        const content = hardBreak && backslashBreak ? line.slice(0, -1) : line
        return content.replace(/\s+/g, ' ').trim() + (continues ? (hardBreak ? '\n' : ' ') : '')
      })
      .join('')
      .trim()
    buffer = []
    if (!text) return

    if (section === 'tips') {
      tips.push(text)
      return
    }

    if (pairingPattern.test(text)) {
      pairings.push(text)
      return
    }

    if (section === 'preparation' || section === 'thermomixPreparation') {
      currentPreparationGroup().paragraphs.push(text)
      return
    }

    notes.push(text)
  }

  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')

  for (const rawLine of lines) {
    const line = rawLine.trim()

    if (!line) {
      flushParagraph()
      continue
    }

    const heading = /^(#{2,6})\s+(.*)$/.exec(line)
    if (heading) {
      flushParagraph()
      const depth = heading[1].length
      const text = heading[2].trim()

      if (depth === 2) {
        section = sectionHeadings[text.toLowerCase()] ?? 'unknown'
        ingredientGroup = undefined
        preparationGroup = undefined
        if (section === 'unknown') notes.push(text)
        continue
      }

      if (section === 'ingredients') {
        const alternative = /^(.+) \(alternativ (.+)\)$/.exec(text)
        const parts = recipeLinks(alternative?.[2] ?? text)
        ingredientGroup = { title: text, items: [] }
        if (parts.length === 1 && parts[0].recipeId) {
          const { text: label, recipeId } = parts[0]
          ingredientGroup = alternative
            ? { title: alternative[1], alternative: { text: label, recipeId }, items: [] }
            : { title: label, titleRecipeId: recipeId, items: [] }
        }
        ingredients.push(ingredientGroup)
      } else if (section === 'preparation' || section === 'thermomixPreparation') {
        preparationGroup = { title: text, paragraphs: [] }
        ;(section === 'thermomixPreparation' ? thermomixPreparation : preparation).push(preparationGroup)
      } else {
        notes.push(text)
      }
      continue
    }

    const listItem = /^[-*]\s+(.*)$/.exec(line)
    if (listItem && section === 'ingredients') {
      flushParagraph()
      const group = currentIngredientGroup()
      const parts = recipeLinks(listItem[1].trim())
      if (parts.some((part) => part.recipeId)) {
        group.itemLinks ??= {}
        group.itemLinks[group.items.length] = parts
      }
      group.items.push(parts.map((part) => part.text).join(''))
      continue
    }

    const quote = /^>\s?(.*)$/.exec(rawLine.trimStart())
    const text = quote ? quote[1] : rawLine.trimStart()

    if (!text.trim()) {
      flushParagraph()
      continue
    }

    buffer.push(text)
  }

  flushParagraph()

  return {
    tips,
    ingredients: ingredients.filter((group) => group.items.length > 0),
    preparation: preparation.filter((group) => group.paragraphs.length > 0),
    thermomixPreparation: thermomixPreparation.filter((group) => group.paragraphs.length > 0),
    pairings,
    notes
  }
}
