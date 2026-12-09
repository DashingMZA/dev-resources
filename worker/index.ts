import {
    categories,
    categoriesWithCounts,
    normalize,
    paginate,
    parsePositiveInt,
    resourceBySlug,
    resources,
    searchResources,
} from './data'
import { resourcesForTopic, topicBySlug, topicsWithCounts } from './topics'
import { detailPage, htmlResponse, listPage, notFoundPage, robotsTxt, sitemapXml, topicsIndexPage } from './pages'

type AssetsBinding = {
    fetch: (request: Request) => Promise<Response>
}

type Env = {
    ASSETS: AssetsBinding
}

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

const handleResources = (request: Request): Response => {
    const url = new URL(request.url)
    const page = parsePositiveInt(url.searchParams.get('page'), 1)
    const limit = Math.min(parsePositiveInt(url.searchParams.get('limit'), 24), 100)
    const filtered = searchResources({
        q: url.searchParams.get('q') ?? '',
        category: url.searchParams.get('category') ?? '',
        sort: url.searchParams.get('sort') ?? 'name',
    })
    const { page: safePage, totalPages, data } = paginate(filtered, page, limit)
    return json({ count: filtered.length, total: filtered.length, page: safePage, limit, totalPages, data }, 200, 60)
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
            topics: topicsWithCounts.length,
            endpoints: {
                categories: '/api/categories',
                resources: '/api/resources?q=&category=&sort=name&page=1&limit=24',
                resource: '/api/resources/<slug>',
                stats: '/api/stats',
                topics: '/api/topics',
                topic: '/api/topics/<slug>?page=1&limit=24',
                health: '/api/health',
            },
        })
    }

    if (path === '/api/health') {
        return json({
            ok: true,
            resources: resources.length,
            categories: categories.length,
            topics: topicsWithCounts.length,
        })
    }

    if (path === '/api/categories') {
        return json({ count: categoriesWithCounts.length, data: categoriesWithCounts })
    }

    if (path === '/api/resources') {
        return handleResources(request)
    }

    if (path.startsWith('/api/resources/')) {
        const slug = decodeURIComponent(path.slice('/api/resources/'.length))
        const resource = resourceBySlug.get(slug)
        if (!resource) {
            return json({ error: 'Resource not found', slug }, 404, 0)
        }
        return json({ data: resource })
    }

    if (path === '/api/stats') {
        return json({
            resources: resources.length,
            categories: categories.length,
            topics: topicsWithCounts.length,
            topCategories: [...categoriesWithCounts].sort((a, b) => b.count - a.count).slice(0, 10),
        })
    }

    if (path === '/api/topics') {
        return json({ count: topicsWithCounts.length, data: topicsWithCounts })
    }

    if (path.startsWith('/api/topics/')) {
        const slug = decodeURIComponent(path.slice('/api/topics/'.length))
        const topic = topicBySlug.get(slug)
        if (!topic) {
            return json({ error: 'Topic not found', slug }, 404, 0)
        }
        const page = parsePositiveInt(url.searchParams.get('page'), 1)
        const limit = Math.min(parsePositiveInt(url.searchParams.get('limit'), 24), 100)
        const items = [...resourcesForTopic(topic)].sort((a, b) => a.name.localeCompare(b.name))
        const { page: safePage, totalPages, data } = paginate(items, page, limit)
        return json(
            {
                topic: { name: topic.name, slug: topic.slug, description: topic.description },
                count: items.length,
                total: items.length,
                page: safePage,
                limit,
                totalPages,
                data,
            },
            200,
            60,
        )
    }

    return json({ error: 'Not found', path: url.pathname }, 404, 0)
}

const relatedResources = (slug: string, limit = 8) => {
    const resource = resourceBySlug.get(slug)
    if (!resource) {
        return []
    }
    const wanted = new Set(resource.categories.map((name) => normalize(name)))
    return resources
        .filter((candidate) => candidate.slug !== slug)
        .map((candidate) => ({
            resource: candidate,
            shared: candidate.categories.filter((name) => wanted.has(normalize(name))).length,
        }))
        .filter((entry) => entry.shared > 0)
        .sort((a, b) => b.shared - a.shared || a.resource.name.localeCompare(b.resource.name))
        .slice(0, limit)
        .map((entry) => entry.resource)
}

const handlePages = (request: Request): Response | null => {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/$/, '') || '/'
    const origin = url.origin
    const canonical = (pathname: string): string => `${origin}${pathname}`
    const page = parsePositiveInt(url.searchParams.get('page'), 1)

    if (path === '/sitemap.xml') {
        return new Response(sitemapXml(origin), {
            headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
        })
    }

    if (path === '/robots.txt') {
        return new Response(robotsTxt(origin), {
            headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
        })
    }

    if (path === '/resources' || path.startsWith('/resources/page/')) {
        const pageNumber = path === '/resources' ? page : parsePositiveInt(path.slice('/resources/page/'.length), 1)
        return htmlResponse(
            listPage({
                title: 'All Resources — Dev Resources',
                heading: 'All Resources',
                description: `${resources.length.toLocaleString()} resources for developers, across ${
                    categories.length
                } categories.`,
                items: searchResources({}),
                page: pageNumber,
                basePath: '/resources',
                canonical: canonical(path),
            }),
        )
    }

    if (path === '/topics') {
        return htmlResponse(topicsIndexPage(canonical(path)))
    }

    if (path.startsWith('/topics/')) {
        const slug = decodeURIComponent(path.slice('/topics/'.length))
        const topic = topicBySlug.get(slug)
        if (!topic) {
            return htmlResponse(notFoundPage(`No topic named "${slug}".`, canonical(path)), 404)
        }
        const items = [...resourcesForTopic(topic)].sort((a, b) => a.name.localeCompare(b.name))
        return htmlResponse(
            listPage({
                title: `${topic.name} — Dev Resources`,
                heading: topic.name,
                description: topic.description,
                items,
                page,
                basePath: `/topics/${topic.slug}`,
                canonical: canonical(path),
            }),
        )
    }

    if (path.startsWith('/category/')) {
        const slug = decodeURIComponent(path.slice('/category/'.length))
        const category = categories.find((entry) => entry.slug === slug)
        if (!category) {
            return htmlResponse(notFoundPage(`No category named "${slug}".`, canonical(path)), 404)
        }
        const items = searchResources({ category: slug })
        return htmlResponse(
            listPage({
                title: `Top ${items.length} ${category.name} Resources — Dev Resources`,
                heading: `Top ${items.length} ${category.name} Resources`,
                description: `${items.length} ${category.name.toLowerCase()} resources for developers.`,
                items,
                page,
                basePath: `/category/${category.slug}`,
                canonical: canonical(path),
            }),
        )
    }

    if (path.startsWith('/resource/')) {
        const slug = decodeURIComponent(path.slice('/resource/'.length))
        const resource = resourceBySlug.get(slug)
        if (!resource) {
            return htmlResponse(notFoundPage(`No resource named "${slug}".`, canonical(path)), 404)
        }
        return htmlResponse(detailPage(resource, relatedResources(slug), canonical(path)))
    }

    return null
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

        if (request.method === 'GET') {
            const page = handlePages(request)
            if (page) {
                return page
            }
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
