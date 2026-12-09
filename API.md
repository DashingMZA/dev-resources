# API

## Live API (Cloudflare Worker)

Deploy this repo as a Cloudflare Worker (see [CLOUDFLARE.md](CLOUDFLARE.md))
and the same data is served as a searchable website plus a JSON API at your
Worker URL — no GitHub token needed:

```bash
curl "<worker-url>/api/resources?q=font&limit=5"
curl "<worker-url>/api/resources?category=ai&page=2"
curl "<worker-url>/api/resources/1001-fonts"
curl "<worker-url>/api/categories"
curl "<worker-url>/api/topics"
curl "<worker-url>/api/topics/mcp-servers"
```

Full endpoint list and parameters are in [CLOUDFLARE.md](CLOUDFLARE.md).

## Raw data (GitHub)

This repository auto-generates the `/db` folder after each commit to `main`. The folder includes two files:

`categories.json` - A list of all categories

`resources.json` - A list of all APIs

You can then use [Octokit](https://github.com/octokit) to fetch the data from the `db` folder.

Here's a minimal snippet on how to accomplish that:

```ts
import { Octokit } from 'octokit'

async function fetchResources(file: string) {
    const octokit = new Octokit({ auth: process.env.GITHUB_ACCESS_TOKEN })

    const { data } = await octokit.rest.repos.getContent({
        owner: 'marcelscruz',
        repo: 'dev-resources',
        path: `/db/${file}.json`,
    })

    if (data.download_url) {
        const result = await fetch(data.download_url)

        if (!result.ok) {
            throw new Error(`Unexpected response ${result.statusText}`)
        }

        return await result.json()
    } else {
        throw new Error('Download URL not found')
    }
}
```

The response will be an object with the following structure:

`categories.json`:

```ts
{
    "count": number,
    "data": [
        {
            "name": string,
            "slug": string
        }
    ]
}
```

`resources.json`:

```ts
{
    "count": number,
    "data": [
        {
            "name": string,
            "categories": [string],
            "description": string,
            "url": string,
            "keywords": [string] // Optional
        }
    ]
}
```
