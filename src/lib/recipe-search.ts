import type { ParsedRecipeBody } from './recipe-body.ts'

export const recipeSearchGroups = [
  { field: 'title', id: 'suche-titel', label: 'Im Titel' },
  { field: 'ingredients', id: 'suche-zutaten', label: 'In den Zutaten' },
  { field: 'recipeText', id: 'suche-rezepttext', label: 'Im Rezepttext' },
  { field: 'pairings', id: 'suche-passt-dazu', label: 'Passt dazu' }
] as const

export type RecipeSearchGroup = (typeof recipeSearchGroups)[number]
export type RecipeSearchFields = Record<RecipeSearchGroup['field'], string>

/** Link labels are recipe content; their Markdown destinations are not. */
const visibleText = (text: string) => text.replace(/\[([^\[\]\n]+)\]\([^\s)]+\)/g, '$1')
const joinText = (parts: (string | undefined)[]) =>
  parts
    .filter(Boolean)
    .map((part) => visibleText(part!))
    .join(' · ')

export function recipeSearchFields(
  recipe: { title: string; category: string; tags: readonly string[]; note?: string; preparationPending?: boolean },
  body: ParsedRecipeBody,
  categoryLabel = recipe.category
): RecipeSearchFields {
  return {
    title: recipe.title,
    ingredients: joinText(body.ingredients.flatMap((group) => [group.title, ...group.items])),
    recipeText: joinText([
      categoryLabel,
      recipe.category,
      ...recipe.tags,
      recipe.note,
      ...body.tips,
      ...(recipe.preparationPending ? [] : [...body.preparation, ...body.thermomixPreparation]).flatMap((group) => [
        group.title,
        ...group.paragraphs
      ]),
      ...body.notes
    ]),
    pairings: joinText(body.pairings)
  }
}

/** A single matching term in a higher-priority field wins, even for multiword queries. */
export function recipeSearchGroup(matchedFields: readonly string[] = []): RecipeSearchGroup {
  return recipeSearchGroups.find((group) => matchedFields.includes(group.field)) ?? recipeSearchGroups[2]
}

const isWordCharacter = (character: string | undefined) => character !== undefined && /[\p{L}\p{N}]/u.test(character)
const foldedCharacters = new Map<string, string>()
const foldCharacter = (character: string) => {
  let folded = foldedCharacters.get(character)
  if (folded === undefined) {
    folded = character
      .toLocaleLowerCase('de')
      .replace(/ß/g, 'ss')
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
    foldedCharacters.set(character, folded)
  }
  return folded
}

/**
 * Ignores case, accents and the spelling of umlauts: "Hähnchen", "haehnchen" and
 * "hahnchen" are equal, and so are "Bún" and "bun". `starts` maps every folded
 * character back to its original position for highlighting.
 */
export function foldSearchText(value: string): { text: string; starts: number[] } {
  let text = ''
  const starts: number[] = []
  for (let index = 0; index < value.length; index++) {
    const folded = foldCharacter(value[index])
    // ä, ae and a all become a (likewise for ö and ü).
    if (folded === 'e' && /[aou]/.test(text.at(-1) ?? '')) continue
    for (const character of folded) {
      text += character
      starts.push(index)
    }
  }
  starts.push(value.length)
  return { text, starts }
}

/** A plural finds the singular too: Kartoffeln → Kartoffel, Nüsse → Nuss. */
const searchTerms = (query: string) =>
  [
    ...new Set(
      foldSearchText(query)
        .text.split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
    )
  ].map((term) => ({
    term,
    stem: term.length >= 5 ? term.replace(/[ens]$/, '') : term
  }))

/** Terms match inside compounds. One or two letters only match at the start of a word. */
const findTerm = (text: string, term: string, from = 0) => {
  let index = text.indexOf(term, from)
  while (index !== -1 && term.length < 3 && isWordCharacter(text[index - 1])) index = text.indexOf(term, index + 1)
  return index
}

const foldedFields = new WeakMap<RecipeSearchFields, Record<RecipeSearchGroup['field'], string>>()
const foldFields = (fields: RecipeSearchFields) => {
  let folded = foldedFields.get(fields)
  if (!folded) {
    folded = Object.fromEntries(
      recipeSearchGroups.map(({ field }) => [field, foldSearchText(fields[field]).text])
    ) as Record<RecipeSearchGroup['field'], string>
    foldedFields.set(fields, folded)
  }
  return folded
}

/** The best matching group, with rank 0 for words starting with a term and 1 for other matches. */
export function rankRecipeSearch(
  fields: RecipeSearchFields,
  query: string
): { group: RecipeSearchGroup; rank: 0 | 1 } | undefined {
  const terms = searchTerms(query)
  if (!terms.length) return undefined
  const folded = foldFields(fields)
  const matched = new Set<string>()
  for (const { stem } of terms) {
    const hits = recipeSearchGroups.filter(({ field }) => findTerm(folded[field], stem) !== -1)
    if (!hits.length) return undefined
    hits.forEach(({ field }) => matched.add(field))
  }
  const group = recipeSearchGroup([...matched])
  const text = folded[group.field]
  const startsWord = terms.some(({ term }) => {
    let index = text.indexOf(term)
    while (index > 0 && isWordCharacter(text[index - 1])) index = text.indexOf(term, index + 1)
    return index !== -1
  })
  return { group, rank: startsWord ? 0 : 1 }
}

export function matchRecipeSearch(fields: RecipeSearchFields, query: string): RecipeSearchGroup | undefined {
  return rankRecipeSearch(fields, query)?.group
}

/** A short extract around the first match, split so the caller can highlight every match. */
export function recipeSearchExcerpt(value: string, query: string): { text: string; match: boolean }[] {
  const { text, starts } = foldSearchText(value)
  const ranges: [number, number][] = []
  for (const { term, stem } of searchTerms(query)) {
    for (let index = findTerm(text, stem); index !== -1; index = findTerm(text, stem, index + stem.length)) {
      const length = text.startsWith(term, index) ? term.length : stem.length
      ranges.push([starts[index], starts[index + length]])
    }
  }
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1])
  const first = ranges[0]?.[0] ?? 0
  // Begin and end between words, so the extract does not open with half a word.
  const start = first > 60 ? value.indexOf(' ', first - 60) + 1 || first : 0
  const limit = first + 100
  const space = value.lastIndexOf(' ', limit)
  const end = limit >= value.length ? value.length : space > first ? space : limit
  const segments: { text: string; match: boolean }[] = []
  let position = Math.min(start, first)
  if (position > 0) segments.push({ text: '…', match: false })
  for (const [from, to] of ranges) {
    if (from < position || from >= end) continue
    if (from > position) segments.push({ text: value.slice(position, from), match: false })
    segments.push({ text: value.slice(from, to), match: true })
    position = to
  }
  if (position < end) segments.push({ text: value.slice(position, end), match: false })
  if (Math.max(position, end) < value.length) segments.push({ text: '…', match: false })
  return segments
}

/** Pagefind 1.5 can return metadata matches for only part of a multiword query.
 * Intersect its per-term results to enforce AND without losing German stemming
 * or the full query's relevance order, metadata matches and excerpts.
 */
export async function searchAllRecipeTerms<Result extends { id: string }>(
  index: {
    search: (query: string, options?: { filters?: Record<string, string[]> }) => Promise<{ results: Result[] }>
  },
  query: string,
  options?: { filters?: Record<string, string[]> }
): Promise<Result[]> {
  const terms = [...new Set(query.toLocaleLowerCase('de').split(/\s+/).filter(Boolean))]
  if (terms.length < 2) return (await index.search(query, options)).results
  const [full, ...individual] = await Promise.all([query, ...terms].map((term) => index.search(term, options)))
  const ids = individual.map((response) => new Set(response.results.map((result) => result.id)))
  return full.results.filter((result) => ids.every((matches) => matches.has(result.id)))
}
