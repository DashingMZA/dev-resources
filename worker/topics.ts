import { normalize, resources } from './data'
import type { ResourceWithSlug } from './data'

// Curated topic collections, in the spirit of devresourc.es/topics. Each
// topic is a filter over the repo data — categories and/or keywords — so a
// topic page never shows a resource that does not match, and counts are
// computed live from db/*.json at deploy time. A topic with no matches
// would simply list nothing, so keep the list to filters that match.

export type Topic = {
    slug: string
    name: string
    description: string
    categories?: Array<string>
    keywords?: Array<string>
}

export const TOPICS: Array<Topic> = [
    {
        slug: 'ai-coding-tools',
        name: 'AI Coding Tools',
        description: 'AI coding assistants, agents and pair programmers.',
        categories: ['AI'],
        keywords: ['claude code', 'codex', 'cursor', 'coding agent', 'ai coding', 'copilot', 'code assistant', 'aider'],
    },
    {
        slug: 'ai-agent-tools',
        name: 'AI Agent Tools',
        description: 'Tools built around autonomous AI agents.',
        categories: ['AI'],
        keywords: ['ai agent', 'ai agents'],
    },
    {
        slug: 'llm-tools',
        name: 'LLM Tools',
        description: 'Tools for working with large language models.',
        categories: ['AI'],
        keywords: ['llm', 'large language model', 'gpt'],
    },
    {
        slug: 'mcp-servers',
        name: 'MCP Servers',
        description: 'Model Context Protocol servers and tooling.',
        keywords: ['mcp'],
    },
    {
        slug: 'prompt-engineering-tools',
        name: 'Prompt Engineering Tools',
        description: 'Tools for writing, testing and managing prompts.',
        keywords: ['prompt'],
    },
    {
        slug: 'svg-icons',
        name: 'SVG Icons',
        description: 'Icon sets and tools with SVG support.',
        categories: ['Icon'],
        keywords: ['svg'],
    },
    {
        slug: 'tailwind-components',
        name: 'Tailwind Components',
        description: 'Component libraries and tools for Tailwind CSS.',
        keywords: ['tailwind'],
    },
    {
        slug: 'css-frameworks',
        name: 'CSS Frameworks',
        description: 'CSS frameworks and component systems.',
        keywords: ['css framework', 'bootstrap', 'bulma', 'tailwind'],
    },
    {
        slug: 'react-libraries',
        name: 'React Libraries',
        description: 'Libraries and tools for React developers.',
        keywords: ['react'],
    },
    {
        slug: 'nextjs-templates',
        name: 'Next.js Templates',
        description: 'Templates, starters and tools for Next.js.',
        keywords: ['next.js', 'nextjs'],
    },
    {
        slug: 'landing-page-templates',
        name: 'Landing Page Templates',
        description: 'Templates and builders for landing pages.',
        keywords: ['landing page'],
    },
    {
        slug: 'cli-tools',
        name: 'CLI Tools',
        description: 'Command-line tools for developers.',
        categories: ['Terminal'],
        keywords: ['cli', 'command line'],
    },
    {
        slug: 'json-tools',
        name: 'JSON Tools',
        description: 'Tools for formatting, validating and exploring JSON.',
        keywords: ['json'],
    },
    {
        slug: 'api-testing-tools',
        name: 'API Testing Tools',
        description: 'Tools for testing and exploring APIs.',
        keywords: ['api testing'],
    },
    {
        slug: 'devops-tools',
        name: 'DevOps Tools',
        description: 'CI/CD, containers and infrastructure tooling.',
        keywords: ['devops', 'docker', 'kubernetes', 'ci/cd'],
    },
    {
        slug: 'python-tools',
        name: 'Python Tools',
        description: 'Libraries and tools for Python developers.',
        keywords: ['python'],
    },
    {
        slug: 'typescript-tools',
        name: 'TypeScript Tools',
        description: 'Libraries and tools for TypeScript developers.',
        keywords: ['typescript'],
    },
    {
        slug: 'no-code-tools',
        name: 'No-Code Tools',
        description: 'Build without writing code.',
        keywords: ['no-code', 'nocode'],
    },
]

const haystack = (resource: ResourceWithSlug): string =>
    normalize([resource.name, resource.description, resource.url, ...(resource.keywords ?? [])].join(' '))

export const matchTopic = (resource: ResourceWithSlug, topic: Topic): boolean => {
    const categoryOk =
        !topic.categories?.length ||
        topic.categories.some((category) => resource.categories.some((name) => normalize(name) === normalize(category)))
    const keywordOk =
        !topic.keywords?.length || topic.keywords.some((keyword) => haystack(resource).includes(normalize(keyword)))
    return categoryOk && keywordOk
}

export const resourcesForTopic = (topic: Topic): Array<ResourceWithSlug> =>
    resources.filter((resource) => matchTopic(resource, topic))

export const topicsWithCounts = TOPICS.map((topic) => ({
    ...topic,
    count: resourcesForTopic(topic).length,
}))

export const topicBySlug = new Map(TOPICS.map((topic) => [topic.slug, topic]))
