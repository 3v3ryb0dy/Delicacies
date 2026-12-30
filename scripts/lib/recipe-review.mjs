import { parsePairingLinks } from '../../src/lib/recipe-body.ts'
import { reviewVariantPhotos } from './gemini-image.mjs'

export function reviewVariantMetadata(recipe, variants) {
  if (!variants.length && !recipe.variantImages?.length && !recipe.variantSources?.length) return []
  const needsSources = Boolean(recipe.source || recipe.variantSources?.length)
  if (
    variants.length !== recipe.variantImages?.length ||
    (needsSources && variants.length !== recipe.variantSources?.length) ||
    recipe.variantImages?.[0] !== recipe.slug ||
    new Set(recipe.variantImages).size !== variants.length
  ) {
    return [
      needsSources
        ? 'provide a distinct image and a source for each variant, starting with the main recipe.'
        : 'provide a distinct image for each variant, starting with the main recipe.'
    ]
  }
  return []
}

export function reviewRecipe(recipe, body, images, recipeIds) {
  const issues = []
  if (recipe.variantImages?.length) {
    issues.push(...reviewVariantPhotos(images.filter((entry) => recipe.variantImages.includes(entry.slug))))
  }
  const records = images.filter((entry) => entry.slug === recipe.slug)
  if (!recipe.image?.trim() || !recipe.imageAlt?.trim()) issues.push('Provide image and imageAlt.')
  if (records.length !== 1 || !records[0].prompt?.trim() || !records[0].alt?.trim()) {
    issues.push('Expected one entry with prompt and alt in docs/recipe-image-prompts.json.')
  }

  const order = ['Tipp', 'Zutaten', 'Zubereitung', 'Zubereitung (Thermomix)']
  let previous = -1
  for (const [, heading] of recipe.body.matchAll(/^##[ \t]+(.+)$/gm)) {
    const index = order.indexOf(heading.trim())
    if (index <= previous) issues.push('Unknown, repeated or misplaced section: ' + heading)
    previous = index
  }

  for (const [name, groups] of [
    ['Zubereitung', body.preparation],
    ['Zubereitung (Thermomix)', body.thermomixPreparation]
  ]) {
    if (!groups.length || recipe.preparationPending) continue
    if (
      groups.length !== body.ingredients.length ||
      groups.some((group, i) => group.title !== body.ingredients[i].title)
    ) {
      issues.push(name + ': match the component headings and order in Zutaten.')
    }
  }
  for (const group of body.ingredients) {
    const title = group.title?.replace(/^\[[^\]]+\]\s+/, '') ?? ''
    if ([title, ...group.items].some((text) => /[\[\]]|\.md\b/.test(text))) {
      issues.push('malformed ingredient recipe link: ' + (group.title ?? recipe.slug))
    }
    const ids = [
      group.titleRecipeId,
      group.alternative?.recipeId,
      ...Object.values(group.itemLinks ?? {})
        .flat()
        .map((part) => part.recipeId)
    ]
    for (const id of ids) {
      if (!id) continue
      if (id === recipe.slug) issues.push('ingredient links to itself: ' + id)
      else if (!recipeIds.has(id)) issues.push('missing ingredient recipe: ' + id)
    }
  }
  const prose = [
    ...body.tips,
    ...body.preparation.flatMap((group) => group.paragraphs),
    ...body.thermomixPreparation.flatMap((group) => group.paragraphs)
  ]
  if (prose.some((text) => /\.md\)/.test(text))) {
    issues.push('Recipe link outside Zutaten or "Passt dazu". Put pairings in a separate paragraph after preparation.')
  }

  for (const line of body.pairings) {
    try {
      for (const segment of parsePairingLinks(line, recipeIds, recipe.slug)) {
        if (segment.recipeId === recipe.slug) issues.push(`pairing links to itself: ${line}`)
        if (!segment.recipeId && /[\[\]]|\.md\b/.test(segment.text)) issues.push(`malformed pairing: ${line}`)
      }
    } catch (error) {
      issues.push(`${error.message}`)
    }
  }
  return issues
}
