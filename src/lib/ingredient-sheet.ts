export function initIngredientSheet(root: HTMLElement, sheet: HTMLElement) {
  const desktop = matchMedia('(min-width: 1280px)')
  const tooltip = document.querySelector<HTMLElement>('#ingredient-amount')!
  const [toggle, prev, next] = sheet.querySelectorAll('button')
  const items = sheet.querySelector<HTMLElement>('#sheet-items')!
  const dots = sheet.querySelector<HTMLElement>('.sheet-dots')!
  const status = sheet.querySelector<HTMLElement>('.sr-only')!
  const panels = [...root.querySelectorAll<HTMLElement>('[data-method-panel]')]
  let steps: HTMLElement[] = []
  let current = -1
  let active: HTMLElement | undefined
  let pinned = false

  function clear() {
    active?.removeAttribute('data-on')
    active = undefined
    pinned = false
    tooltip.hidden = true
    items.querySelector('.selected')?.classList.remove('selected')
  }

  function select(index: number) {
    if (index === current || !steps[index]) return
    clear()
    steps[current]?.removeAttribute('data-reading')
    current = index
    const step = steps[index]
    step.dataset.reading = ''
    prev.disabled = index === 0
    next.disabled = index === steps.length - 1
    status.textContent = 'Merkzettel ' + (index + 1) + ' von ' + steps.length
    const dot = dots.children[index] as HTMLElement
    dots.querySelector('.current')?.classList.remove('current')
    dot.classList.add('current')
    dots.scrollLeft = dot.offsetLeft - dots.clientWidth / 2
    items.replaceChildren()
    const seen = new Map<string, number>()
    for (const word of step.querySelectorAll<HTMLElement>('[data-ingredient]')) {
      const { amount, ingredient } = word.dataset
      const key = amount + ' ' + ingredient
      if (!seen.has(key)) {
        seen.set(key, items.childElementCount)
        const row = document.createElement('div')
        if (amount) {
          const value = document.createElement('b')
          value.textContent = amount
          row.append(value)
        }
        row.append(ingredient!)
        items.append(row)
      }
      word.dataset.row = String(seen.get(key))
    }
    items.scrollTop = 0
  }

  function follow() {
    if (desktop.matches || !steps.length) {
      sheet.hidden = true
      return
    }
    sheet.hidden =
      steps[0].getBoundingClientRect().top > innerHeight - 100 || steps.at(-1)!.getBoundingClientRect().bottom < 75
    if (sheet.hidden) return
    const line = Math.max(100, innerHeight * 0.29)
    let index = 0
    while (index + 1 < steps.length && steps[index + 1].getBoundingClientRect().top <= line) index++
    select(index)
  }

  function refresh() {
    clear()
    steps[current]?.removeAttribute('data-reading')
    current = -1
    steps = panels
      .filter((panel) => !panel.hidden)
      .flatMap((panel) => [...panel.querySelectorAll<HTMLElement>('p:has([data-ingredient])')])
    dots.replaceChildren(...steps.map(() => document.createElement('span')))
    follow()
  }

  function show(word: HTMLElement) {
    clear()
    if (desktop.matches) {
      const rect = word.getBoundingClientRect()
      tooltip.textContent = word.dataset.amount || 'Nach Bedarf'
      tooltip.hidden = false
      const margin = tooltip.offsetWidth / 2 + 8
      tooltip.style.left = Math.max(margin, Math.min(innerWidth - margin, rect.left + rect.width / 2)) + 'px'
      tooltip.style.top =
        (rect.top < tooltip.offsetHeight + 90 ? rect.bottom + tooltip.offsetHeight + 8 : rect.top - 8) + 'px'
    } else {
      select(steps.indexOf(word.closest('p')!))
      sheet.hidden = false
      if (items.hidden) toggle.click()
      const row = items.children[Number(word.dataset.row)] as HTMLElement
      row.classList.add('selected')
      if (row.offsetTop < items.scrollTop || row.offsetTop + row.offsetHeight > items.scrollTop + items.clientHeight)
        items.scrollTop = row.offsetTop
    }
    active = word
    word.dataset.on = ''
  }
  function move(delta: number) {
    const index = current + delta
    if (!steps[index]) return
    select(index)
    steps[index].scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  prev.onclick = () => move(-1)
  next.onclick = () => move(1)
  toggle.onclick = () => {
    items.hidden = !items.hidden
    toggle.setAttribute('aria-expanded', String(!items.hidden))
  }
  for (const word of root.querySelectorAll<HTMLElement>('[data-ingredient]')) {
    word.tabIndex = 0
    word.setAttribute('role', 'button')
    word.setAttribute('aria-label', [word.textContent, word.dataset.amount].filter(Boolean).join(', '))
    word.onpointerenter = (e) => {
      if (e.pointerType === 'mouse' && !pinned) show(word)
    }
    word.onpointerleave = (e) => {
      if (e.pointerType === 'mouse' && active === word && !pinned) clear()
    }
    word.onfocus = () => {
      if (word.matches(':focus-visible')) show(word)
    }
    word.onblur = () => {
      if (active === word) clear()
    }
    word.onclick = () => {
      if (active === word && pinned) clear()
      else {
        show(word)
        pinned = true
      }
    }
    word.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        word.click()
      }
    }
  }
  document.addEventListener('pointerdown', (e) => {
    if (e.target instanceof Element && !e.target.closest('[data-ingredient]')) clear()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') clear()
  })
  const observer = new MutationObserver(refresh)
  panels.forEach((panel) => observer.observe(panel, { attributes: true, attributeFilter: ['hidden'] }))
  window.addEventListener(
    'scroll',
    () => {
      if (desktop.matches) clear()
      else follow()
    },
    { passive: true }
  )
  // Mobile browser chrome changes viewport height while scrolling. Keep the
  // selected paragraph and the sheet's internal scroll position intact.
  desktop.addEventListener('change', refresh)
  window.addEventListener('resize', follow)
  root.dataset.ingredientsReady = ''
  refresh()
}
