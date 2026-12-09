import categoriesJson from '../db/categories.json'
import resourcesJson from '../db/resources.json'

// Shared dataset for the API and the server-rendered pages. The Worker
// bundles the generated db/*.json files at deploy time, so a redeploy picks
// up whatever the auto-update bot last committed to main. No database, KV
// or R2 is needed: the whole dataset is 1,453 resources.

export type CategoryEntry = {
    name: string
    slug: string
}

export type Resource = {
    name: string
    description: string
    categories: Array<string>
    url: string
    keywords?: Array<string>
}

export type ResourceWithSlug = Resource & {
    slug: string
}

type CategoriesFile = {
    count: number
    data: Array<CategoryEntry>
}

type ResourcesFile = {
    count: number
    data: Array<Resource>
}

export const categories = ((categoriesJson as unknown) as CategoriesFile).data
const rawResources = ((resourcesJson as unknown) as ResourcesFile).data

export const normalize = (value: string): string =>
    value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')

const slugify = (value: string): string => {
    const slug = normalize(value)
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    return slug || 'resource'
}

// Slugs are derived from names, so they are stable across deploys as long
// as the name does not change. Colliding names get a -2, -3 suffix.
const usedSlugs = new Set<string>()
export const resources: Array<ResourceWithSlug> = rawResources.map((resource) => {
    const base = slugify(resource.name)
    let slug = base
    let suffix = 2
    while (usedSlugs.has(slug)) {
        slug = `${base}-${suffix}`
        suffix += 1
    }
    usedSlugs.add(slug)
    return { ...resource, slug }
})

export const resourceBySlug = new Map(resources.map((resource) => [resource.slug, resource]))

export const categoryBySlug = new Map(categories.map((category) => [category.slug, category]))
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

export const categoriesWithCounts = categories.map((category) => ({
    ...category,
    count: resourceCountBySlug.get(category.slug) ?? 0,
}))

export type SearchParams = {
    q?: string
    category?: string
    sort?: string
}

export const searchResources = ({ q = '', category = '', sort = 'name' }: SearchParams): Array<ResourceWithSlug> => {
    const words = normalize(q).trim().split(/\s+/).filter(Boolean)
    let filtered = resources

    if (category) {
        const known = categoryBySlug.get(category.toLowerCase())
        const wanted = normalize(known ? known.name : category)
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
        return [...filtered].sort((a, b) => b.name.localeCompare(a.name))
    }
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name))
}

export const paginate = <T>(
    items: Array<T>,
    page: number,
    limit: number,
): { page: number; totalPages: number; data: Array<T> } => {
    const totalPages = Math.max(1, Math.ceil(items.length / limit))
    const safePage = Math.min(Math.max(1, page), totalPages)
    const start = (safePage - 1) * limit
    return { page: safePage, totalPages, data: items.slice(start, start + limit) }
}

export const parsePositiveInt = (value: string | null, fallback: number): number => {
    const parsed = value === null ? Number.NaN : Number.parseInt(value, 10)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}
