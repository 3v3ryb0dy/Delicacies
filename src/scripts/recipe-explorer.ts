/**
 * Home page recipe explorer.
 *
 * Owns category navigation, tag filtering, Pagefind search, the remembered "Versuchsküche
 * anzeigen" preference and the scroll handling that keeps results clear
 * of the sticky filter bar.
 *
 * This lives in a module (loaded by `RecipeExplorer.astro`) instead of an
 * `is:inline` script so `astro check` type-checks it. The DOM contract is the
 * `data-*` attributes and ids rendered by that component.
 */

// Explicit `.ts` so the module also loads under `node --test` (plain Node
// resolves extensions, unlike Vite).
import { showWipPreferenceKey, untestedHiddenAttribute } from '../config/preferences.ts'
import {
  rankRecipeSearch,
  recipeSearchExcerpt,
  recipeSearchGroup,
  recipeSearchGroups,
  searchAllRecipeTerms,
  type RecipeSearchFields,
  type RecipeSearchGroup
} from '../lib/recipe-search.ts'
import {
  afterPageLayout,
  initRecipeNavigation,
  currentOverviewSnapshot,
  saveOverviewSnapshot,
  type OverviewSnapshot
} from '../lib/recipe-navigation.ts'

export type PagefindResultData = {
  url: string
  excerpt: string
  meta: { title?: string; category?: string }
}

export type PagefindAdapter = {
  init: () => Promise<unknown>
  search: (
    query: string,
    options?: { filters?: Record<string, string[]> }
  ) => Promise<{ results: { id: string; matchedMetaFields?: string[]; data: () => Promise<PagefindResultData> }[] }>
}

/** 'keep' only scrolls when the view starts above the sticky bar, e.g. after typing mid-list. */
type ResultsScroll = boolean | 'keep'

export type RecipeExplorerOptions = {
  /**
   * Loads the Pagefind bundle for a URL, returning null when search is not
   * available. Overridable so tests can run without a built site.
   */
  loadPagefind?: (url: string) => Promise<PagefindAdapter | null>
}

export type RecipeExplorerHandle = {
  ready: Promise<void>
  search: (query: string, options?: { scroll?: ResultsScroll }) => Promise<void>
  activeFilters: () => Record<string, string[]>
}

type FallbackCard = {
  title: string
  category: string
  url: string
  card: HTMLElement
  fields: RecipeSearchFields
}

async function defaultLoadPagefind(url: string): Promise<PagefindAdapter | null> {
  try {
    const pagefind = (await import(/* @vite-ignore */ url)) as PagefindAdapter
    await pagefind.init()
    return pagefind
  } catch {
    // `astro dev` has no Pagefind bundle; the caller falls back to the cards.
    return null
  }
}

function required<T extends Element>(element: T | null, selector: string): T {
  if (!element) throw new Error(`Recipe explorer: "${selector}" is missing from the page.`)
  return element
}

export function initRecipeExplorer(options: RecipeExplorerOptions = {}): RecipeExplorerHandle | undefined {
  const doc = document
  const win = window
  const computedStyle = getComputedStyle
  const root = doc.getElementById('rezepte')
  if (!root) return undefined

  const loadPagefind = options.loadPagefind ?? defaultLoadPagefind
  const pagefindUrl = root.dataset.pagefindUrl
  const basePath = root.dataset.basePath ?? '/'

  const cardList = required(doc.getElementById('rezept-liste'), '#rezept-liste')
  const searchArea = required(doc.getElementById('suche-bereich'), '#suche-bereich')
  const searchList = required(doc.getElementById('suche-liste'), '#suche-liste')
  const searchEmpty = required(doc.getElementById('suche-leer'), '#suche-leer')
  const status = required(doc.getElementById('rezept-status'), '#rezept-status')
  const input = required(doc.querySelector<HTMLInputElement>('#rezept-suche'), '#rezept-suche')
  const stickyBar = required(doc.querySelector<HTMLElement>('[data-sticky-bar]'), '[data-sticky-bar]')
  const wipControl = required(doc.querySelector<HTMLElement>('[data-wip-control]'), '[data-wip-control]')
  const wipToggle = required(doc.querySelector<HTMLInputElement>('#show-wip'), '#show-wip')
  const noResults = doc.getElementById('keine-treffer')
  const resetButtons = Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-reset-filters]'))
  const activeFilterBar = doc.querySelector<HTMLElement>('[data-active-filters]')
  const activeFilterChips = doc.querySelector<HTMLElement>('[data-active-filter-chips]')
  const untestedHits = doc.querySelector<HTMLButtonElement>('[data-untested-hits]')
  const untestedHitsLabel = doc.querySelector<HTMLElement>('[data-untested-hits-label]')
  const clearSearch = doc.querySelector<HTMLButtonElement>('[data-clear-search]')
  const categoryPrevious = doc.querySelector<HTMLButtonElement>('[data-category-previous]')
  const categoryNext = doc.querySelector<HTMLButtonElement>('[data-category-next]')
  const emptyBlock = doc.querySelector<HTMLElement>('[data-empty-block]')
  const emptyEntries = Array.from(doc.querySelectorAll<HTMLElement>('[data-empty-category]'))
  const sections = Array.from(doc.querySelectorAll<HTMLElement>('[data-category-section]'))
  const cards = Array.from(doc.querySelectorAll<HTMLElement>('[data-recipe]'))
  const categoryLinks = Array.from(doc.querySelectorAll<HTMLAnchorElement>('[data-category-link]'))
  const searchLinks = Array.from(doc.querySelectorAll<HTMLAnchorElement>('[data-search-link]'))
  const navigationLinks = [...categoryLinks, ...searchLinks]
  const navigationId = (link: HTMLAnchorElement) => link.dataset.searchLink ?? link.dataset.categoryLink ?? ''
  const navigationLabel = required(doc.querySelector<HTMLElement>('[data-navigation-label]'), '[data-navigation-label]')
  const categoryNav = required(doc.querySelector<HTMLElement>('[data-category-nav]'), '[data-category-nav]')
  const tagButtons = Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-filter-tag]'))

  let persistence: Pick<Storage, 'getItem' | 'setItem'> | undefined
  try {
    persistence = localStorage
  } catch {
    // Reading `localStorage` itself throws in locked-down browser modes.
    persistence = undefined
  }

  let showWip = false
  try {
    showWip = persistence?.getItem(showWipPreferenceKey) === 'true'
  } catch {
    // Browsing still works when storage is unavailable.
  }
  wipToggle.checked = showWip
  wipControl.hidden = false

  // Untested recipes are marked up visible so they stay reachable without
  // JavaScript; the layout hides them before the first paint when the stored
  // preference says so, and this keeps that flag in step with the toggle.
  const syncUntestedVisibility = () => {
    if (showWip) doc.documentElement.removeAttribute(untestedHiddenAttribute)
    else doc.documentElement.setAttribute(untestedHiddenAttribute, '')
  }
  syncUntestedVisibility()

  const availableTotal = () => cards.filter((card) => showWip || card.dataset.wip !== 'true').length
  const activeTags = new Set<string>()
  let pagefind: PagefindAdapter | null = null
  let pagefindFailed = false
  let searchToken = 0
  let debounce: ReturnType<typeof setTimeout> | undefined

  const beginResultsChange = () => {
    clearTimeout(debounce)
    debounce = undefined
    ++searchToken
    ++restorationToken
    restoring = false
  }

  const resultsOffset = () => {
    const stickyTop = parseFloat(computedStyle(stickyBar).top) || 0
    return stickyTop + stickyBar.getBoundingClientRect().height + 16
  }

  // Native category links use the same measured clearance as filtering.
  // Scroll padding and scroll margin add together, so subtract the global padding.
  const updateAnchorOffset = () => {
    const padding = parseFloat(computedStyle(doc.documentElement).scrollPaddingTop) || 0
    doc.documentElement.style.setProperty('--recipe-focus-offset', resultsOffset() + 'px')
    // The stylesheet drops the padding while focus is inside the bar; links still need it.
    const effectivePadding = stickyBar.matches(':focus-within')
      ? resultsOffset()
      : parseFloat(computedStyle(doc.documentElement).scrollPaddingTop) || padding
    root.style.setProperty('--recipe-anchor-margin', Math.max(0, resultsOffset() - effectivePadding) + 'px')
  }
  updateAnchorOffset()
  new ResizeObserver(updateAnchorOffset).observe(stickyBar)

  const scrollToResults = (mode: ResultsScroll = true) => {
    if (!mode) return
    const target = searchArea.hidden ? cardList : searchArea
    const offset = resultsOffset()
    if (mode === 'keep' && target.getBoundingClientRect().top >= offset - 1) return
    win.scrollTo({
      top: Math.max(0, win.scrollY + target.getBoundingClientRect().top - offset),
      behavior: 'instant'
    })
  }

  const chipBase =
    'focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide'
  const chipActive = 'border-transparent bg-ink text-paper'
  const chipIdle = 'border-rule bg-paper-raised text-ink-soft transition-colors hover:text-ink'
  const tagBase =
    'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold tracking-wide transition-colors'
  const tagActive = 'bg-ink text-paper'
  const tagIdle = 'bg-paper-sunken text-ink-soft'

  const categoryTargets = [...sections, ...emptyEntries].filter((section) =>
    categoryLinks.some((link) => link.dataset.categoryLink === section.id)
  )
  const searchGroups = new Map<string, { section: HTMLElement; list: HTMLElement; count: HTMLElement; total: number }>()
  let currentCategory: string | undefined
  let categoryFrame = 0

  const updateCurrentCategory = () => {
    categoryFrame = 0
    const offset = resultsOffset()
    const listBounds = (searchArea.hidden ? cardList : searchArea).getBoundingClientRect()
    let current = ''
    let currentTop = -Infinity
    if (listBounds.bottom > offset) {
      const targets = searchArea.hidden ? categoryTargets : Array.from(searchGroups.values(), (group) => group.section)
      for (const section of targets) {
        if (!section.getClientRects().length) continue
        const id = section.id
        const top = section.getBoundingClientRect().top
        if (top > offset + 1) continue
        // Empty categories can share a row; retain the linked destination there.
        if (top > currentTop || (top === currentTop && win.location.hash === '#' + id)) {
          current = id
          currentTop = top
        }
      }
    }
    const changed = current !== currentCategory
    currentCategory = current
    navigationLinks.forEach((link) => {
      const isActive = !link.hidden && navigationId(link) === current
      link.className = chipBase + ' ' + (isActive ? chipActive : chipIdle)
      if (isActive) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
      if (isActive && changed) {
        // Reveal the active link on narrow screens without moving the page vertically.
        const bounds = link.getBoundingClientRect()
        const navBounds = categoryNav.getBoundingClientRect()
        if (bounds.left < navBounds.left) categoryNav.scrollLeft += bounds.left - navBounds.left
        else if (bounds.right > navBounds.right) categoryNav.scrollLeft += bounds.right - navBounds.right
      }
    })
  }
  const scheduleCategoryUpdate = () => {
    if (!categoryFrame) categoryFrame = win.requestAnimationFrame(updateCurrentCategory)
  }
  win.addEventListener('scroll', scheduleCategoryUpdate, { passive: true })
  win.addEventListener('resize', scheduleCategoryUpdate)
  win.addEventListener('hashchange', scheduleCategoryUpdate)
  const categoryObserver = new ResizeObserver(scheduleCategoryUpdate)
  categoryObserver.observe(cardList)
  categoryObserver.observe(stickyBar)

  const activeFilters = () => {
    const filters: Record<string, string[]> = {}
    if (!showWip) filters.wip = ['false']
    if (activeTags.size) filters.tag = Array.from(activeTags)
    return filters
  }

  const updateCategoryOverflow = () => {
    const overflow = categoryNav.scrollWidth > categoryNav.clientWidth + 2
    if (categoryPrevious) {
      categoryPrevious.hidden = !overflow
      categoryPrevious.disabled = categoryNav.scrollLeft <= 1
    }
    if (categoryNext) {
      categoryNext.hidden = !overflow
      categoryNext.disabled = categoryNav.scrollLeft + categoryNav.clientWidth >= categoryNav.scrollWidth - 2
    }
  }
  categoryNav.addEventListener('scroll', updateCategoryOverflow, { passive: true })
  new ResizeObserver(updateCategoryOverflow).observe(categoryNav)
  for (const [button, direction] of [
    [categoryPrevious, -1],
    [categoryNext, 1]
  ] as const) {
    button?.addEventListener('click', () => {
      categoryNav.scrollBy({ left: direction * categoryNav.clientWidth * 0.75, behavior: 'instant' })
      updateCategoryOverflow()
    })
  }

  const paintButtons = () => {
    tagButtons.forEach((button) => {
      const isActive = activeTags.has(button.dataset.filterTag ?? '')
      button.setAttribute('aria-pressed', String(isActive))
      const chip = button.querySelector<HTMLElement>('[data-chip-label]')
      if (!chip) return
      chip.className = tagBase + ' ' + (isActive ? tagActive : tagIdle)
    })
  }

  const matchesTags = (card: HTMLElement) =>
    !activeTags.size || (card.dataset.tags ?? '').split(/\s+/).some((tag) => activeTags.has(tag))
  const matches = (card: HTMLElement) => (showWip || card.dataset.wip !== 'true') && matchesTags(card)

  const syncNavigation = (available: Set<string>) => {
    const searching = !searchArea.hidden
    navigationLinks.forEach((link) => {
      link.hidden = Boolean(link.dataset.searchLink) !== searching || !available.has(navigationId(link))
    })
    navigationLabel.textContent = searching ? 'Zu Fundstelle' : 'Zu Kategorie'
    categoryNav.setAttribute('aria-label', searching ? 'Fundstellen der Suchergebnisse' : 'Rezeptkategorien')
    categoryPrevious?.setAttribute('aria-label', searching ? 'Vorherige Fundstellen' : 'Vorherige Kategorien')
    categoryNext?.setAttribute('aria-label', searching ? 'Weitere Fundstellen' : 'Weitere Kategorien')
    scheduleCategoryUpdate()
    updateCategoryOverflow()
  }

  const applyFilters = () => {
    let visible = 0
    cards.forEach((card) => {
      const ok = matches(card)
      required(card.closest<HTMLElement>('[data-recipe-item]'), '[data-recipe-item]').hidden = !ok
      if (ok) visible += 1
    })
    doc.querySelectorAll<HTMLElement>('[data-subcategory-section]').forEach((section) => {
      section.hidden = !section.querySelector('[data-recipe-item]:not([hidden])')
    })
    sections.forEach((section) => {
      const visibleCards = Array.from(
        section.querySelectorAll<HTMLElement>('[data-recipe-item]:not([hidden]) [data-recipe]')
      )
      const count = visibleCards.length
      const untestedCount = visibleCards.filter((card) => card.dataset.wip === 'true').length
      section.hidden = count === 0
      required(section.querySelector<HTMLElement>('[data-category-count]'), '[data-category-count]').textContent =
        showWip
          ? `${count - untestedCount} bewährt · ${untestedCount} Versuchsküche`
          : count === 1
            ? '1 Rezept'
            : count + ' Rezepte'
    })
    const total = availableTotal()

    if (emptyBlock) emptyBlock.hidden = activeTags.size > 0
    if (noResults) noResults.hidden = visible > 0

    syncNavigation(new Set(cards.filter(matches).map((card) => card.dataset.category ?? '')))

    if (visible === total) status.textContent = total === 1 ? '1 Rezept' : total + ' Rezepte'
    else status.textContent = visible + ' von ' + total + ' Rezepten'
    scheduleCategoryUpdate()
  }

  const escapeHtml = (value: string) =>
    value.replace(
      /[&<>"']/g,
      (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] as string
    )

  const fallbackCards: FallbackCard[] = cards.map((card) => ({
    title: card.dataset.title ?? 'Rezept',
    category: card.dataset.categoryLabel ?? '',
    url: card.querySelector('a')?.getAttribute('href') ?? '#',
    card,
    fields: card.dataset.searchFields
      ? (JSON.parse(card.dataset.searchFields) as RecipeSearchFields)
      : {
          title: card.dataset.title ?? '',
          ingredients: '',
          recipeText: [card.dataset.categoryLabel, card.dataset.category, card.dataset.tags]
            .filter(Boolean)
            .join(' · '),
          pairings: ''
        }
  }))

  const pathOf = (url: string) => new URL(url, win.location.href).pathname
  const cardsByPath = new Map(fallbackCards.map((entry) => [pathOf(entry.url), entry.card]))
  const categoryIcons = new Map(
    categoryLinks.map((link) => [link.dataset.categoryLabel, link.querySelector('svg')?.outerHTML ?? ''])
  )

  // One image element per recipe moves between renders, so photos do not blink on each letter.
  const thumbnails = new Map<HTMLElement, HTMLImageElement>()
  const thumbnail = (card: HTMLElement) => {
    let image = thumbnails.get(card)
    const source = card.querySelector('img')
    if (!image && source) {
      image = doc.createElement('img')
      // The overview photos are reused. The title is next to the image, so it needs no alt text.
      image.alt = ''
      image.sizes = '7rem'
      image.srcset = source.getAttribute('srcset') ?? ''
      image.src = source.getAttribute('src') ?? ''
      image.className = 'h-full w-full object-cover'
      thumbnails.set(card, image)
    }
    return image
  }

  const excerptHtml = (text: string, query: string) =>
    recipeSearchExcerpt(text, query)
      .map((part) => (part.match ? '<mark>' + escapeHtml(part.text) + '</mark>' : escapeHtml(part.text)))
      .join('')

  // Pagefind already prefixes result URLs with the site base (it derives it
  // from where its bundle is served), so only add the base when it is absent.
  const resolveResultUrl = (url: string) => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//')) return url
    const base = basePath.replace(/\/$/, '')
    if (!base || url === base || url.startsWith(base + '/')) return url
    return base + (url.startsWith('/') ? url : '/' + url)
  }

  const showSections = () => {
    cardList.hidden = false
    searchArea.hidden = true
    searchArea.removeAttribute('aria-busy')
    applyFilters()
  }

  const appendResult = (
    url: string,
    title: string,
    meta: string,
    excerptHtml: string,
    matchGroup: RecipeSearchGroup
  ) => {
    const card = cardsByPath.get(pathOf(url))
    meta ||= card?.dataset.categoryLabel ?? ''
    const categoryIcon = categoryIcons.get(meta) ?? ''
    const item = doc.createElement('li')
    item.innerHTML =
      '<a href="' +
      escapeHtml(url) +
      '" class="focus-ring border-rule bg-paper-raised hover:border-ink/25 flex items-center gap-4 rounded-2xl border p-3 transition-colors sm:gap-5">' +
      '<span data-thumbnail aria-hidden="true" class="bg-paper-sunken text-accent/60 font-display grid aspect-4/3 w-24 shrink-0 place-items-center overflow-hidden rounded-xl text-2xl font-semibold sm:w-28">' +
      escapeHtml(title.slice(0, 1)) +
      '</span>' +
      '<span class="flex min-w-0 flex-col gap-1">' +
      '<span class="font-display text-lg font-semibold tracking-tight">' +
      escapeHtml(title) +
      '</span>' +
      (meta
        ? '<span class="text-accent inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em]">' +
          categoryIcon +
          escapeHtml(meta) +
          (card?.dataset.wip === 'true'
            ? '<span class="text-ink-soft font-normal normal-case tracking-normal">· Ungetestet</span>'
            : '') +
          '</span>'
        : '') +
      (excerptHtml
        ? '<span class="text-ink-soft line-clamp-2 text-sm leading-relaxed">' + excerptHtml + '</span>'
        : '') +
      '</span></a>'
    const image = card && thumbnail(card)
    if (image) item.querySelector('[data-thumbnail]')?.replaceChildren(image)
    let group = searchGroups.get(matchGroup.id)
    if (!group) {
      const section = doc.createElement('section')
      section.dataset.searchGroup = matchGroup.field
      section.id = matchGroup.id
      const heading = doc.createElement('h3')
      heading.className = 'font-display text-2xl font-semibold'
      heading.textContent = matchGroup.label
      const count = doc.createElement('span')
      count.className = 'text-xs text-ink-soft tabular-nums'
      const header = doc.createElement('div')
      header.className = 'mb-4 flex items-baseline justify-between gap-4 border-b border-rule pb-3'
      header.appendChild(heading)
      header.appendChild(count)
      const list = doc.createElement('ul')
      list.className = 'flex flex-col gap-2'
      section.appendChild(header)
      section.appendChild(list)
      group = { section, list, count, total: 0 }
      searchGroups.set(matchGroup.id, group)
    }
    group.list.appendChild(item)
    group.total++
    group.count.textContent = group.total === 1 ? '1 Treffer' : group.total + ' Treffer'
  }

  const beginSearchRender = () => {
    // Build the next groups offscreen. Keep the current list and navigation in
    // place until all asynchronous work has finished, so the page cannot shrink
    // to an empty list and clamp the browser's scroll position between queries.
    searchGroups.clear()
    searchEmpty.hidden = true
  }

  const finishSearch = () => {
    // Fixed field priority between groups; engine relevance within each group.
    const sections = recipeSearchGroups.flatMap(({ id }) => {
      const group = searchGroups.get(id)
      return group ? [group.section] : []
    })
    searchList.replaceChildren(...sections)
    cardList.hidden = true
    searchArea.hidden = false
    searchArea.removeAttribute('aria-busy')
    syncNavigation(new Set(searchGroups.keys()))
  }

  /** Matches the switch currently hides. */
  const countUntestedHits = (query: string) =>
    showWip
      ? 0
      : fallbackCards.filter(
          ({ card, fields }) => card.dataset.wip === 'true' && matchesTags(card) && rankRecipeSearch(fields, query)
        ).length
  const paintUntestedHits = (count: number, visible: number) => {
    searchEmpty.textContent = count ? 'Kein Treffer bei den bewährten Rezepten.' : 'Keine Rezepte gefunden.'
    if (!untestedHits || !untestedHitsLabel) return
    untestedHits.hidden = !count
    untestedHitsLabel.textContent = (visible ? '+' + count : count + ' Treffer') + ' in der Versuchsküche anzeigen'
  }

  const localHits = (query: string) =>
    fallbackCards
      .filter((entry) => matches(entry.card))
      .flatMap((entry) => {
        const match = rankRecipeSearch(entry.fields, query)
        return match ? [{ ...entry, ...match }] : []
      })
      .sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, 'de'))

  const renderLocalSearch = (query: string, hits: ReturnType<typeof localHits>) => {
    beginSearchRender()
    if (hits.length === 0) {
      searchEmpty.hidden = false
      status.textContent = 'Keine Treffer'
      return
    }

    hits.forEach((entry) => {
      const detail =
        entry.group.field === 'title'
          ? entry.fields.ingredients || entry.fields.recipeText
          : entry.fields[entry.group.field]
      appendResult(entry.url, entry.title, entry.category, excerptHtml(detail, query), entry.group)
    })

    status.textContent = hits.length === 1 ? '1 Treffer' : hits.length + ' Treffer'
  }

  const runSearch = async (query: string, { scroll = true }: { scroll?: ResultsScroll } = {}) => {
    const token = ++searchToken
    const untested = countUntestedHits(query)
    const showLocal = (hits: ReturnType<typeof localHits>) => {
      paintUntestedHits(untested, hits.length)
      renderLocalSearch(query, hits)
      finishSearch()
      scrollToResults(scroll)
    }
    // The page already contains every searchable text, so matches appear without
    // a request. Pagefind only helps when nothing matches, e.g. with a typo.
    const hits = localHits(query)
    if (hits.length || untested || pagefindFailed) {
      showLocal(hits)
      return
    }
    searchArea.setAttribute('aria-busy', 'true')

    if (!pagefind && !pagefindFailed) {
      pagefind = pagefindUrl ? await loadPagefind(pagefindUrl) : null
      if (!pagefind) pagefindFailed = true
      if (token !== searchToken) return
    }

    if (!pagefind) {
      showLocal(hits)
      return
    }

    const filters = activeFilters()
    let results: (PagefindResultData & { group: RecipeSearchGroup })[]
    try {
      const matches = await searchAllRecipeTerms(pagefind, query, Object.keys(filters).length ? { filters } : undefined)
      if (token !== searchToken) return
      results = await Promise.all(
        matches.map(async (result) => ({
          ...(await result.data()),
          group: recipeSearchGroup(result.matchedMetaFields)
        }))
      )
    } catch {
      if (token !== searchToken) return
      pagefindFailed = true
      pagefind = null
      showLocal(hits)
      return
    }
    if (token !== searchToken) return

    paintUntestedHits(0, results.length)
    beginSearchRender()
    if (results.length === 0) {
      searchEmpty.hidden = false
      status.textContent = 'Keine Treffer'
      finishSearch()
      scrollToResults(scroll)
      return
    }

    results.forEach((result) => {
      const url = resolveResultUrl(result.url)
      const meta = result.meta?.category ?? ''
      // Pagefind highlights matches, so its excerpt markup is inserted as is.
      appendResult(url, result.meta?.title ?? 'Rezept', meta, result.excerpt, result.group)
    })

    finishSearch()
    status.textContent = results.length === 1 ? '1 Treffer' : results.length + ' Treffer'
    scrollToResults(scroll)
  }

  const overviewUrl = new URL(basePath, win.location.href).href
  let stateQuery = ''
  let originatingRecipe: string | undefined
  let editingSearch = false
  let restoring = false
  let restorationToken = 0
  let scrollSaveTimer: ReturnType<typeof setTimeout> | undefined
  const cancelScrollSave = () => {
    clearTimeout(scrollSaveTimer)
    scrollSaveTimer = undefined
  }
  const readView = (recipe?: string): OverviewSnapshot => {
    if (recipe) originatingRecipe = recipe
    return {
      url: win.location.href,
      query: stateQuery,
      tags: Array.from(activeTags),
      showWip,
      scrollY: win.scrollY,
      categoryScrollLeft: categoryNav.scrollLeft,
      ...(originatingRecipe ? { recipe: originatingRecipe } : {})
    }
  }
  const saveView = () => {
    cancelScrollSave()
    if (!restoring) saveOverviewSnapshot(readView(), win)
  }
  const savedView = initRecipeNavigation({ overviewUrl, readOverview: (recipe) => readView(recipe) })

  const syncLinks = () => {
    navigationLinks.forEach((link) => {
      const url = new URL(win.location.href)
      url.hash = navigationId(link)
      link.href = url.href
    })
  }
  const writeUrl = (mode: 'push' | 'replace', hash = '') => {
    const url = new URL(win.location.href)
    url.searchParams.delete('q')
    url.searchParams.delete('tag')
    if (stateQuery) url.searchParams.set('q', stateQuery)
    activeTags.forEach((tag) => url.searchParams.append('tag', tag))
    url.hash = hash
    try {
      if (mode === 'push' && url.href !== win.location.href)
        win.history.pushState({ ...win.history.state }, '', url.href)
      else win.history.replaceState(win.history.state, '', url.href)
    } catch {
      /* Filtering remains usable without history. */
    }
    syncLinks()
    saveView()
  }
  const paintActiveFilters = () => {
    if (!activeFilterBar || !activeFilterChips) return
    activeFilterChips.innerHTML = ''
    const addChip = (label: string, remove: () => void) => {
      const button = doc.createElement('button')
      button.type = 'button'
      button.className =
        'focus-ring inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full bg-ink px-3 py-1 text-xs font-semibold text-paper'
      button.textContent = label + ' ×'
      button.setAttribute('aria-label', label + ' entfernen')
      button.addEventListener('click', () => {
        saveView()
        beginResultsChange()
        editingSearch = false
        remove()
        writeUrl('push')
        void updateFilteredResults()
        // Removing the focused chip must not lose keyboard focus to the body.
        const next = activeFilterChips.querySelector<HTMLButtonElement>('button')
        ;(next ?? input).focus({ preventScroll: true })
      })
      activeFilterChips.appendChild(button)
    }
    // The query is already visible in its field. Repeating it here would make the
    // sticky bar grow, and push the page down, on the first letter.
    activeTags.forEach((tag) => addChip(tag, () => activeTags.delete(tag)))
    activeFilterBar.hidden = activeTags.size === 0
    updateAnchorOffset()
  }
  const updateFilteredResults = ({ scroll = true }: { scroll?: ResultsScroll } = {}) => {
    paintButtons()
    paintActiveFilters()
    if (stateQuery.trim().length >= 2) return runSearch(stateQuery.trim(), { scroll })
    showSections()
    scrollToResults(scroll)
    return undefined
  }
  const onQueryChange = () => {
    saveView()
    beginResultsChange()
    stateQuery = input.value
    writeUrl(editingSearch ? 'replace' : 'push')
    editingSearch = true
    // Typing updates the results in place and only keeps their start in view.
    // Enter, a filter click or a group link requests a scroll to the results.
    const update = () => {
      debounce = undefined
      // A single letter leaves the overview, and the reading position, as they are.
      const unchanged = searchArea.hidden && stateQuery.trim().length < 2
      void updateFilteredResults({ scroll: unchanged ? false : 'keep' })
    }
    const query = stateQuery.trim()
    if (query.length < 2 || pagefindFailed || localHits(query).length || countUntestedHits(query)) update()
    else {
      // Wait for a pause before asking Pagefind about a word the page does not contain.
      paintActiveFilters()
      debounce = setTimeout(update, 180)
    }
  }
  const clearQuery = () => {
    if (!input.value) return
    input.value = ''
    editingSearch = false
    onQueryChange()
    editingSearch = false
    // A short ring confirms the reset; the button itself fades out in CSS.
    if (!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      input.animate?.(
        [
          { boxShadow: '0 0 0 1px var(--color-accent), 0 0 0 0 var(--color-accent)' },
          { boxShadow: '0 0 0 1px var(--color-accent), 0 0 0 10px transparent' }
        ],
        { duration: 450, easing: 'ease-out' }
      )
  }
  // Keep the field focused while pressing the button, so its ring does not flicker.
  clearSearch?.addEventListener('mousedown', (event) => event.preventDefault())
  clearSearch?.addEventListener('click', () => {
    clearQuery()
    input.focus({ preventScroll: true })
  })
  untestedHits?.addEventListener('click', (event) => {
    wipToggle.checked = true
    // The button disappears. From the keyboard continue in the field, one arrow key
    // before the results. A tap must not open the on-screen keyboard, so it moves to the switch.
    ;(event.detail === 0 ? input : wipToggle).focus({ preventScroll: true })
    wipToggle.dispatchEvent(new Event('change'))
  })

  const focusSearch = () => {
    input.focus({ preventScroll: true })
    input.select()
    const { top, bottom } = input.getBoundingClientRect()
    if (top < (parseFloat(computedStyle(stickyBar).top) || 0) || bottom > win.innerHeight) scrollToResults()
  }
  const resultLinks = () => Array.from(searchList.querySelectorAll<HTMLAnchorElement>('a'))
  doc.addEventListener('keydown', (event) => {
    // Shift is allowed: "/" is Shift+7 on a German keyboard.
    if (event.key !== '/' || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target as HTMLElement | null
    if (target?.closest?.('input:not([type=checkbox]), textarea, select, [contenteditable], dialog')) return
    event.preventDefault()
    focusSearch()
  })
  searchArea.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    if (event.key === 'Escape') {
      event.preventDefault()
      focusSearch()
      return
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (event.key === 'ArrowUp' && event.target === untestedHits) {
      event.preventDefault()
      focusSearch()
      return
    }
    const links = resultLinks()
    const index = links.indexOf(event.target as HTMLAnchorElement)
    if (!step || index === -1) return
    event.preventDefault()
    if (index + step < 0) focusSearch()
    else links[index + step]?.focus()
  })
  input.addEventListener('input', onQueryChange)
  input.addEventListener('blur', () => {
    editingSearch = false
  })
  input.addEventListener('keydown', (event) => {
    // Input methods use the same keys to choose a suggestion.
    if (event.isComposing) return
    if (event.key === 'Escape' && input.value) {
      event.preventDefault()
      clearQuery()
    }
    if (event.key === 'ArrowDown' && !searchArea.hidden) {
      const first = resultLinks()[0] ?? (untestedHits?.hidden === false ? untestedHits : undefined)
      if (first) {
        event.preventDefault()
        first.focus()
      }
    }
    if (event.key === 'Enter') {
      editingSearch = false
      clearTimeout(debounce)
      debounce = undefined
      void updateFilteredResults()
    }
  })
  const hashTarget = (): HTMLElement | null => {
    let id = ''
    try {
      id = decodeURIComponent(win.location.hash.slice(1))
    } catch {
      return null
    }
    if (!searchArea.hidden && searchGroups.has(id)) return searchGroups.get(id)!.section
    if (
      !searchArea.hidden &&
      (categoryLinks.some((link) => link.dataset.categoryLink === id || 'suche-' + link.dataset.categoryLink === id) ||
        recipeSearchGroups.some((group) => group.id === id))
    )
      return searchArea
    return doc.getElementById(id)
  }
  const scrollToHash = (focus = false) => {
    const target = hashTarget()
    if (!target?.getClientRects().length) return
    updateAnchorOffset()
    win.scrollTo({
      top: Math.max(0, win.scrollY + target.getBoundingClientRect().top - resultsOffset()),
      behavior: 'instant'
    })
    if (focus) {
      target.tabIndex = -1
      target.focus({ preventScroll: true })
    }
    scheduleCategoryUpdate()
  }
  navigationLinks.forEach((link) => {
    link.addEventListener('click', async (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      saveView()
      editingSearch = false
      // Cancel an in-flight search's automatic scroll before navigating its groups.
      beginResultsChange()
      const token = restorationToken
      const pending = updateFilteredResults({ scroll: false })
      if (pending) {
        restoring = true
        await pending
        if (token !== restorationToken) return
        restoring = false
      }
      writeUrl('push', navigationId(link))
      scrollToHash(event.detail === 0)
      saveView()
    })
  })
  tagButtons.forEach((button) => {
    button.addEventListener('click', () => {
      saveView()
      beginResultsChange()
      editingSearch = false
      const tag = button.dataset.filterTag
      if (!tag) return
      if (activeTags.has(tag)) activeTags.delete(tag)
      else activeTags.add(tag)
      writeUrl('push')
      return updateFilteredResults()
    })
  })
  wipToggle.addEventListener('change', () => {
    saveView()
    beginResultsChange()
    editingSearch = false
    showWip = wipToggle.checked
    try {
      persistence?.setItem(showWipPreferenceKey, String(showWip))
    } catch {
      /* In-memory preference still works. */
    }
    syncUntestedVisibility()
    // Preference-only changes need an entry too, even though the URL is identical.
    try {
      win.history.pushState({ ...win.history.state }, '', win.location.href)
    } catch {
      /* Optional history. */
    }
    saveView()
    return updateFilteredResults({ scroll: false })
  })
  resetButtons.forEach((button) =>
    button.addEventListener('click', () => {
      saveView()
      beginResultsChange()
      editingSearch = false
      activeTags.clear()
      stateQuery = ''
      input.value = ''
      writeUrl('push')
      void updateFilteredResults()
      input.focus({ preventScroll: true })
    })
  )

  const restoreView = async (snapshot?: OverviewSnapshot, traversal = false) => {
    cancelScrollSave()
    clearTimeout(debounce)
    debounce = undefined
    ++searchToken
    const token = ++restorationToken
    restoring = true
    editingSearch = false
    const url = new URL(win.location.href)
    stateQuery = url.searchParams.get('q') ?? ''
    input.value = stateQuery
    activeTags.clear()
    url.searchParams.getAll('tag').forEach((tag) => {
      if (tagButtons.some((button) => button.dataset.filterTag === tag)) activeTags.add(tag)
    })
    if (snapshot) showWip = snapshot.showWip
    originatingRecipe = snapshot?.recipe
    const anchor = hashTarget()
    if (!snapshot && anchor?.matches('[data-recipe]') && anchor.dataset.wip === 'true') showWip = true
    wipToggle.checked = showWip
    syncUntestedVisibility()
    syncLinks()
    const layout = Promise.resolve(updateFilteredResults({ scroll: false }))
    await afterPageLayout(layout, () => {
      if (token !== restorationToken) return
      updateAnchorOffset()
      if (snapshot) {
        win.scrollTo({ top: snapshot.scrollY, behavior: 'instant' })
        updateCurrentCategory()
        categoryNav.scrollLeft = snapshot.categoryScrollLeft
      } else if (win.location.hash) scrollToHash()
      else if (stateQuery || activeTags.size) scrollToResults()
      else if (traversal) win.scrollTo({ top: 0, behavior: 'instant' })
    })
    if (token !== restorationToken) return
    restoring = false
    saveView()
    updateCategoryOverflow()
  }
  const ready = restoreView(savedView)
  win.history.scrollRestoration = 'manual'
  win.addEventListener('popstate', () => {
    void restoreView(currentOverviewSnapshot(overviewUrl, win), true)
  })
  win.addEventListener('pageshow', (event) => {
    win.history.scrollRestoration = 'manual'
    if (event.persisted) void restoreView(currentOverviewSnapshot(overviewUrl, win), true)
  })
  win.addEventListener('pagehide', () => {
    cancelScrollSave()
    win.history.scrollRestoration = 'auto'
  })
  const scheduleSave = () => {
    if (restoring || scrollSaveTimer !== undefined) return
    // History writes count as navigations, even without a URL change. A frame
    // throttle can exceed Chromium's 200 writes / 10s limit while scrolling.
    // Sample the latest position twice a second; actions/departure save immediately.
    scrollSaveTimer = setTimeout(saveView, 500)
  }
  win.addEventListener('scroll', scheduleSave, { passive: true })
  categoryNav.addEventListener('scroll', scheduleSave, { passive: true })

  return { search: runSearch, activeFilters, ready }
}
