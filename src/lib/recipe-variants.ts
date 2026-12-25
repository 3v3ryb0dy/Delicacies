import type { ParsedRecipeBody } from './recipe-body.ts'

export type RecipeVariant = { label: string; body: ParsedRecipeBody }

// A labelled component replaces the corresponding component in the other variants.
// Unlabelled components are shared, including their original position in cooking order.
export function recipeVariants(body: ParsedRecipeBody): RecipeVariant[] {
  const marker = /^\[([^\]]+)\]\s+(.+)$/
  const labels = body.ingredients.flatMap((group) => {
    const match = group.title?.match(marker)
    return match ? [match[1]] : []
  })
  if (!labels.length) return []
  if (new Set(labels).size < 2 || body.thermomixPreparation.length)
    throw new Error('Use at least two recipe variants with one preparation method.')
  return [...new Set(labels)].map((label) => {
    function select<T extends { title?: string }>(groups: T[]) {
      return groups.flatMap((group) => {
        const match = group.title?.match(marker)
        if (!match) return [group]
        return match[1] === label ? [{ ...group, title: match[2] }] : []
      })
    }
    return { label, body: { ...body, ingredients: select(body.ingredients), preparation: select(body.preparation) } }
  })
}

export function initRecipeVariants(root: HTMLElement, win: Window = window) {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-variant-button]')]
  const panels = [...root.querySelectorAll<HTMLElement>('[data-variant]')]
  const selector = root.querySelector<HTMLElement>('[data-variant-selector]')
  if (!selector || !buttons.length) return
  const select = (value: string) => {
    for (const panel of panels) panel.hidden = panel.dataset.variant !== value
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.variantButton === value))
  }
  const restore = () => {
    const requested = new URL(win.location.href).searchParams.get('variante')
    select((buttons.find((button) => button.value === requested) ?? buttons[0]).dataset.variantButton!)
  }
  for (const button of buttons)
    button.addEventListener('click', () => {
      select(button.dataset.variantButton!)
      const url = new URL(win.location.href)
      if (button === buttons[0]) url.searchParams.delete('variante')
      else url.searchParams.set('variante', button.value)
      win.history.replaceState(win.history.state, '', url)
    })
  restore()
  selector.hidden = false
  win.addEventListener('pageshow', restore)
}
