import categoriesJson from '../db/categories.json'
import resourcesJson from '../db/resources.json'

// The Worker bundles the generated db/*.json files at deploy time, so a
// redeploy picks up whatever the auto-update bot last committed to main.
// No database, KV or R2 is needed: the whole dataset is 1,453 resources.

type CategoryEntry = {
    name: string
    slug: string
}

type Resource = {
    name: string
    description: string
    categories: Array<string>
    url: string
    keywords?: Array<string>
}

type CategoriesFile = {
    count: number
    data: Array<CategoryEntry>
}

type ResourcesFile = {
    count: number
    data: Array<Resource>
}

type AssetsBinding = {
    fetch: (request: Request) => Promise<Response>
}

type Env = {
    ASSETS: AssetsBinding
}

const categories = ((categoriesJson as unknown) as CategoriesFile).data
const resources = ((resourcesJson as unknown) as ResourcesFile).data

const categoryBySlug = new Map(categories.map((category) => [category.slug, category]))
const slugByCategoryName = new Map(categories.map((category) => [category.name.toLowerCase(), category.slug]))

const resourceCountBySlug = new Map<string, number>()
for (const resource of resources) {
    for (const name of resource.categories) {
        const slug = slugByCategoryName.get(name.toLowerCase())
        if (slug) {
            resourceCountBySlug.set(slug, (resourceCountBySlug.get(slug) ?? 0) + 1)
        }
    }
}

const categoriesWithCounts = categories.map((category) => ({
    ...category,
    count: resourceCountBySlug.get(category.slug) ?? 0,
}))

const corsHeaders = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': '*',
}

const json = (data: unknown, status = 200, cacheSeconds = 300): Response =>
    new Response(JSON.stringify(data), {
        status,
        headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': `public, max-age=${cacheSeconds}`,
            ...corsHeaders,
        },
    })

const normalize = (value: string): string =>
    value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')

const parsePositiveInt = (value: string | null, fallback: number): number => {
    const parsed = value === null ? Number.NaN : Number.parseInt(value, 10)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

const handleResources = (request: Request): Response => {
    const url = new URL(request.url)
    const words = normalize(url.searchParams.get('q') ?? '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
    const categoryParam = url.searchParams.get('category') ?? ''
    const sort = url.searchParams.get('sort') ?? 'name'
    const page = parsePositiveInt(url.searchParams.get('page'), 1)
    const limit = Math.min(parsePositiveInt(url.searchParams.get('limit'), 24), 100)

    let filtered = resources

    if (categoryParam) {
        const known = categoryBySlug.get(categoryParam.toLowerCase())
        const wanted = normalize(known ? known.name : categoryParam)
        filtered = filtered.filter((resource) => resource.categories.some((name) => normalize(name) === wanted))
    }

    if (words.length > 0) {
        filtered = filtered.filter((resource) => {
            const haystack = normalize(
                [resource.name, resource.description, resource.url, ...(resource.keywords ?? [])].join(' '),
            )
            return words.every((word) => haystack.includes(word))
        })
    }

    if (sort === '-name') {
        filtered = [...filtered].sort((a, b) => b.name.localeCompare(a.name))
    } else {
        filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name))
    }

    const total = filtered.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const safePage = Math.min(page, totalPages)
    const start = (safePage - 1) * limit

    return json(
        {
            count: total,
            total,
            page: safePage,
            limit,
            totalPages,
            data: filtered.slice(start, start + limit),
        },
        200,
        60,
    )
}

const handleApi = (request: Request): Response => {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/$/, '') || '/'

    if (path === '/api') {
        return json({
            name: 'Dev Resources API',
            description: 'Searchable directory of resources for developers.',
            resources: resources.length,
            categories: categories.length,
            endpoints: {
                categories: '/api/categories',
                resources: '/api/resources?q=&category=&sort=name&page=1&limit=24',
                stats: '/api/stats',
                health: '/api/health',
            },
        })
    }

    if (path === '/api/health') {
        return json({ ok: true, resources: resources.length, categories: categories.length })
    }

    if (path === '/api/categories') {
        return json({ count: categoriesWithCounts.length, data: categoriesWithCounts })
    }

    if (path === '/api/resources') {
        return handleResources(request)
    }

    if (path === '/api/stats') {
        return json({
            resources: resources.length,
            categories: categories.length,
            topCategories: [...categoriesWithCounts].sort((a, b) => b.count - a.count).slice(0, 10),
        })
    }

    return json({ error: 'Not found', path: url.pathname }, 404, 0)
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url)

        if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
            if (request.method === 'OPTIONS') {
                return new Response(null, { status: 204, headers: corsHeaders })
            }
            if (request.method !== 'GET') {
                return json({ error: 'Method not allowed' }, 405, 0)
            }
            return handleApi(request)
        }

        if (request.method !== 'GET' && request.method !== 'HEAD') {
            return new Response('Method not allowed', { status: 405 })
        }

        // Static site (public/) — run_worker_first is on, so the Worker
        // dispatches to the asset binding itself, with an SPA fallback.
        const asset = await env.ASSETS.fetch(request)
        if (asset.status !== 404) {
            return asset
        }
        return env.ASSETS.fetch(new Request(new URL('/index.html', url), request))
    },
}
