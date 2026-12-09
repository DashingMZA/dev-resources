const LIMIT = 24

const searchInput = document.getElementById('search')
const categorySelect = document.getElementById('category')
const sortSelect = document.getElementById('sort')
const pillsEl = document.getElementById('pills')
const metaEl = document.getElementById('meta')
const gridEl = document.getElementById('grid')
const emptyEl = document.getElementById('empty')
const errorEl = document.getElementById('error')
const paginationEl = document.getElementById('pagination')
const statsEl = document.getElementById('stats')

const state = {
    q: '',
    category: '',
    sort: 'name',
    page: 1,
}

const escapeHtml = (value) =>
    value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))

const readStateFromUrl = () => {
    const params = new URLSearchParams(window.location.search)
    state.q = params.get('q') ?? ''
    state.category = params.get('category') ?? ''
    state.sort = params.get('sort') ?? 'name'
    state.page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
    searchInput.value = state.q
    categorySelect.value = state.category
    sortSelect.value = state.sort
}

const writeStateToUrl = () => {
    const params = new URLSearchParams()
    if (state.q) params.set('q', state.q)
    if (state.category) params.set('category', state.category)
    if (state.sort !== 'name') params.set('sort', state.sort)
    if (state.page > 1) params.set('page', String(state.page))
    const query = params.toString()
    window.history.replaceState(null, '', query ? `/?${query}` : '/')
}

const renderPills = (categories) => {
    const all = document.createElement('button')
    all.type = 'button'
    all.className = 'pill'
    all.dataset.slug = ''
    all.textContent = 'All'
    all.setAttribute('aria-pressed', state.category === '' ? 'true' : 'false')
    all.addEventListener('click', () => {
        state.category = ''
        state.page = 1
        syncCategoryControls()
        loadResources()
    })
    pillsEl.append(all)

    for (const category of categories) {
        const pill = document.createElement('button')
        pill.type = 'button'
        pill.className = 'pill'
        pill.dataset.slug = category.slug
        pill.textContent = `${category.name} (${category.count})`
        pill.setAttribute('aria-pressed', state.category === category.slug ? 'true' : 'false')
        pill.addEventListener('click', () => {
            state.category = category.slug
            state.page = 1
            syncCategoryControls()
            loadResources()
        })
        pillsEl.append(pill)
    }
}

const syncCategoryControls = () => {
    categorySelect.value = state.category
    for (const pill of pillsEl.querySelectorAll('.pill')) {
        pill.setAttribute('aria-pressed', pill.dataset.slug === state.category ? 'true' : 'false')
    }
}

const renderResources = (result) => {
    errorEl.hidden = true
    emptyEl.hidden = result.data.length > 0
    metaEl.textContent =
        result.total === 0
            ? 'No resources found'
            : `Showing ${1 + (result.page - 1) * result.limit}–${Math.min(
                  result.page * result.limit,
                  result.total,
              )} of ${result.total.toLocaleString()} resources`

    gridEl.innerHTML = result.data
        .map(
            (resource) => `<article class="card">
                <h2><a href="/resource/${escapeHtml(resource.slug)}"><img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(
                    resource.url,
                )}&sz=32" alt="" loading="lazy" />${escapeHtml(resource.name)}</a></h2>
                <p>${escapeHtml(resource.description)}</p>
                <div class="tags">${resource.categories
                    .map((category) => `<span class="tag">${escapeHtml(category)}</span>`)
                    .join('')}</div>
                <p class="visit"><a href="${escapeHtml(resource.url)}" target="_blank" rel="noopener noreferrer">Visit site &nearr;</a></p>
            </article>`,
        )
        .join('')

    renderPagination(result)
}

const renderPagination = (result) => {
    paginationEl.innerHTML = ''
    if (result.totalPages <= 1) {
        return
    }

    const addButton = (label, page, { disabled = false, current = false } = {}) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = label
        button.disabled = disabled
        if (current) {
            button.setAttribute('aria-current', 'page')
        }
        button.addEventListener('click', () => {
            state.page = page
            loadResources()
            window.scrollTo({ top: 0, behavior: 'smooth' })
        })
        paginationEl.append(button)
    }

    addButton('← Prev', result.page - 1, { disabled: result.page <= 1 })

    const start = Math.max(1, Math.min(result.page - 2, result.totalPages - 4))
    const end = Math.min(result.totalPages, start + 4)
    for (let page = start; page <= end; page += 1) {
        addButton(String(page), page, { current: page === result.page })
    }

    addButton('Next →', result.page + 1, { disabled: result.page >= result.totalPages })
}

const loadResources = async () => {
    writeStateToUrl()
    const params = new URLSearchParams({ page: String(state.page), limit: String(LIMIT), sort: state.sort })
    if (state.q) params.set('q', state.q)
    if (state.category) params.set('category', state.category)

    try {
        const response = await fetch(`/api/resources?${params}`)
        if (!response.ok) {
            throw new Error(`API returned ${response.status}`)
        }
        renderResources(await response.json())
    } catch {
        errorEl.hidden = false
        gridEl.innerHTML = ''
        metaEl.textContent = ''
        paginationEl.innerHTML = ''
    }
}

const loadCategories = async () => {
    try {
        const response = await fetch('/api/categories')
        if (!response.ok) {
            throw new Error(`API returned ${response.status}`)
        }
        const result = await response.json()
        for (const category of result.data) {
            const option = document.createElement('option')
            option.value = category.slug
            option.textContent = `${category.name} (${category.count})`
            categorySelect.append(option)
        }
        categorySelect.value = state.category
        renderPills(result.data)
        statsEl.textContent = `${result.count} categories`
    } catch {
        statsEl.textContent = ''
    }
}

const loadStats = async () => {
    try {
        const response = await fetch('/api/stats')
        if (!response.ok) {
            return
        }
        const result = await response.json()
        statsEl.textContent = `${result.resources.toLocaleString()} resources · ${result.categories} categories`
    } catch {
        // Stats line is decorative; categories load covers the fallback.
    }
}

let searchTimer
searchInput.addEventListener('input', () => {
    window.clearTimeout(searchTimer)
    searchTimer = window.setTimeout(() => {
        state.q = searchInput.value.trim()
        state.page = 1
        loadResources()
    }, 250)
})

categorySelect.addEventListener('change', () => {
    state.category = categorySelect.value
    state.page = 1
    syncCategoryControls()
    loadResources()
})

sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value
    state.page = 1
    loadResources()
})

readStateFromUrl()
loadStats()
loadCategories()
loadResources()
