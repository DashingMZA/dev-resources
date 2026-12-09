import { categoriesWithCounts, paginate, resources } from './data'
import type { CategoryEntry, ResourceWithSlug } from './data'
import { topicsWithCounts } from './topics'
import type { Topic } from './topics'

// Server-rendered HTML pages: resource detail, category and topic listings,
// the all-resources listing, the topics index, sitemap and robots. The
// homepage itself stays a static SPA (public/); these pages exist so every
// resource and collection has a shareable, indexable URL, like
// devresourc.es/resource/<slug>/<id>. Only data from the repo is shown —
// no invented descriptions, About text or FAQs.

export const escapeHtml = (value: string): string =>
    value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))

const favicon = (resource: ResourceWithSlug): string =>
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(resource.url)}&sz=32`

const categorySlug = (name: string): string =>
    categoriesWithCounts.find((category) => category.name.toLowerCase() === name.toLowerCase())?.slug ??
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-')

const layout = ({
    title,
    description,
    canonical,
    body,
}: {
    title: string
    description: string
    canonical: string
    body: string
}): string =>
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<link rel="canonical" href="${escapeHtml(canonical)}" />
<meta property="og:title" content="${escapeHtml(title)}" />
<meta property="og:description" content="${escapeHtml(description)}" />
<meta property="og:type" content="website" />
<link rel="stylesheet" href="/styles.css" />
</head>
<body>
<header class="site-header"><div class="wrap"><p class="crumbs"><a href="/">Dev Resources</a> &middot; <a href="/resources">All resources</a> &middot; <a href="/topics">Topics</a> &middot; <a href="/api">API</a></p></div></header>
<main class="wrap">${body}</main>
<footer class="site-footer"><div class="wrap"><p>Data from <a href="https://github.com/DashingMZA/dev-resources">DashingMZA/dev-resources</a> &middot; <a href="/api">JSON API</a> &middot; <a href="/sitemap.xml">Sitemap</a></p></div></footer>
</body>
</html>`

const resourceCard = (resource: ResourceWithSlug): string =>
    `<article class="card">
<h2><a href="/resource/${resource.slug}"><img src="${favicon(resource)}" alt="" loading="lazy" />${escapeHtml(
        resource.name,
    )}</a></h2>
<p>${escapeHtml(resource.description)}</p>
<div class="tags">${resource.categories
        .map((category) => `<a class="tag" href="/category/${categorySlug(category)}">${escapeHtml(category)}</a>`)
        .join('')}</div>
<p class="visit"><a href="${escapeHtml(
        resource.url,
    )}" target="_blank" rel="noopener noreferrer">Visit site &nearr;</a></p>
</article>`

const pagination = (page: number, totalPages: number, basePath: string): string => {
    if (totalPages <= 1) {
        return ''
    }
    const link = (target: number, label: string, attrs = ''): string =>
        `<a href="${target === 1 ? basePath : `${basePath}?page=${target}`}"${attrs}>${label}</a>`
    const start = Math.max(1, Math.min(page - 2, totalPages - 4))
    const end = Math.min(totalPages, start + 4)
    let buttons = ''
    buttons += page <= 1 ? '<button type="button" disabled>&larr; Prev</button>' : link(page - 1, '&larr; Prev')
    for (let p = start; p <= end; p += 1) {
        buttons += p === page ? `<button type="button" aria-current="page">${p}</button>` : link(p, String(p))
    }
    buttons +=
        page >= totalPages ? '<button type="button" disabled>Next &rarr;</button>' : link(page + 1, 'Next &rarr;')
    return `<nav class="pagination" aria-label="Pages">${buttons}</nav>`
}

export const listPage = ({
    title,
    heading,
    description,
    items,
    page,
    basePath,
    canonical,
}: {
    title: string
    heading: string
    description: string
    items: Array<ResourceWithSlug>
    page: number
    basePath: string
    canonical: string
}): string => {
    const total = items.length
    const totalPages = Math.max(1, Math.ceil(total / 30))
    const safePage = Math.min(Math.max(1, page), totalPages)
    const { data } = paginate(items, safePage, 30)
    const start = total === 0 ? 0 : 1 + (safePage - 1) * 30
    const end = Math.min(safePage * 30, total)
    return layout({
        title,
        description,
        canonical,
        body: `<h1>${escapeHtml(heading)}</h1>
<p class="tagline">${escapeHtml(description)}</p>
<p class="meta">${
            total === 0 ? 'No resources found' : `Showing ${start}&ndash;${end} of ${total.toLocaleString()} resources`
        }</p>
<div class="grid">${data.map(resourceCard).join('')}</div>
${pagination(safePage, totalPages, basePath)}`,
    })
}

export const detailPage = (resource: ResourceWithSlug, related: Array<ResourceWithSlug>, canonical: string): string => {
    const firstCategory = resource.categories[0]
    let hostname = resource.url
    try {
        hostname = new URL(resource.url).hostname
    } catch {
        // Keep the raw URL as the label when it does not parse.
    }
    return layout({
        title: `${resource.name} — Dev Resources`,
        description: resource.description,
        canonical,
        body: `<p class="crumbs"><a href="/">Home</a> / ${
            firstCategory
                ? `<a href="/category/${categorySlug(firstCategory)}">${escapeHtml(firstCategory)}</a> / `
                : ''
        }${escapeHtml(resource.name)}</p>
<h1><img src="${favicon(resource)}" alt="" /> ${escapeHtml(resource.name)}</h1>
<p class="tagline">${escapeHtml(resource.description)}</p>
<p><a class="visit-button" href="${escapeHtml(
            resource.url,
        )}" target="_blank" rel="noopener noreferrer">Visit ${escapeHtml(hostname)} &nearr;</a></p>
<div class="tags">${resource.categories
            .map((category) => `<a class="tag" href="/category/${categorySlug(category)}">${escapeHtml(category)}</a>`)
            .join('')}</div>
${
    resource.keywords?.length
        ? `<p class="meta">Keywords: ${resource.keywords.map((keyword) => escapeHtml(keyword)).join(', ')}</p>`
        : ''
}
<p class="meta"><a href="/api/resources/${resource.slug}">View as JSON</a></p>
${
    related.length > 0
        ? `<h2>More in ${escapeHtml(firstCategory ?? 'Dev Resources')}</h2><div class="grid">${related
              .map(resourceCard)
              .join('')}</div>`
        : ''
}`,
    })
}

export const topicsIndexPage = (canonical: string): string =>
    layout({
        title: 'Topics — Dev Resources',
        description: 'Curated collections of developer resources, grouped by topic.',
        canonical,
        body: `<h1>Topics</h1>
<p class="tagline">Curated collections of resources, grouped by topic.</p>
<div class="grid">${topicsWithCounts
            .map(
                (topic: Topic & { count: number }) => `<article class="card">
<h2><a href="/topics/${topic.slug}">${escapeHtml(topic.name)}</a></h2>
<p>${escapeHtml(topic.description)}</p>
<p class="meta">${topic.count.toLocaleString()} resources</p>
</article>`,
            )
            .join('')}</div>`,
    })

export const notFoundPage = (message: string, canonical: string): string =>
    layout({
        title: 'Not found — Dev Resources',
        description: message,
        canonical,
        body: `<h1>Not found</h1><p class="tagline">${escapeHtml(
            message,
        )}</p><p><a href="/">Back to all resources</a></p>`,
    })

export const htmlResponse = (html: string, status = 200): Response =>
    new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })

export const sitemapXml = (origin: string): string => {
    const paths = [
        '/',
        '/resources',
        '/topics',
        ...categoriesWithCounts.map((category: CategoryEntry) => `/category/${category.slug}`),
        ...topicsWithCounts.map((topic) => `/topics/${topic.slug}`),
        ...resources.map((resource) => `/resource/${resource.slug}`),
    ]
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `<url><loc>${origin}${path}</loc></url>`).join('\n')}
</urlset>`
}

export const robotsTxt = (origin: string): string => `User-agent: *
Allow: /

Sitemap: ${origin}/sitemap.xml
`
