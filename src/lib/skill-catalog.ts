import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Build-time view of public/data/agent-skills.json (the same file the
// interactive catalog loads in the browser), for the static /skills/ pages.
type RepoRow = [name: string, stars: number, branch: string, aggregator: 0 | 1]
type SkillRow = [
  name: string,
  desc: string,
  repo: number,
  path: string,
  userInvoked: 0 | 1,
  cat: number,
  copies: number,
  pick: string,
]
type Catalog = { date: string; repos: RepoRow[]; cats: string[]; rows: SkillRow[] }

export type CatalogSkill = {
  name: string
  desc: string
  repo: string
  stars: number
  url: string
  copies: number
  pick: string
}

export type CatalogCategory = {
  index: number
  name: string
  slug: string
  // Skills from original repos, plus aggregator copies that made the post,
  // the same set the interactive catalog shows by default
  skills: CatalogSkill[]
  repoCount: number
  topRepos: { repo: string; count: number }[]
}

export const POST_URL = '/blog/best-claude-code-skills/'

export const categorySlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const fmtK = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '')}k` : String(n)

let cached: { date: string; total: number; categories: CatalogCategory[] } | undefined

export function loadCatalog() {
  if (cached) return cached
  const data = JSON.parse(
    readFileSync(join(process.cwd(), 'public/data/agent-skills.json'), 'utf8'),
  ) as Catalog

  const categories: CatalogCategory[] = data.cats.map((name, index) => ({
    index,
    name,
    slug: categorySlug(name),
    skills: [],
    repoCount: 0,
    topRepos: [],
  }))

  for (const r of data.rows) {
    const [repo, stars, branch, agg] = data.repos[r[2]]
    if (agg === 1 && !r[7]) continue
    categories[r[5]].skills.push({
      name: r[0],
      desc: r[1],
      repo,
      stars,
      url: `https://github.com/${repo}/blob/${branch}/${r[3]}`,
      copies: r[6],
      pick: r[7],
    })
  }

  for (const c of categories) {
    c.skills.sort(
      (a, b) =>
        (b.pick ? 1 : 0) - (a.pick ? 1 : 0) ||
        b.copies - a.copies ||
        b.stars - a.stars ||
        a.name.localeCompare(b.name),
    )
    const perRepo = new Map<string, number>()
    for (const s of c.skills) perRepo.set(s.repo, (perRepo.get(s.repo) ?? 0) + 1)
    c.repoCount = perRepo.size
    c.topRepos = [...perRepo.entries()]
      .map(([repo, count]) => ({ repo, count }))
      .sort((a, b) => b.count - a.count || a.repo.localeCompare(b.repo))
      .slice(0, 5)
  }

  const slugs = new Set(categories.map((c) => c.slug))
  if (slugs.size !== categories.length) throw new Error('skill catalog: two categories share a slug')

  cached = { date: data.date, total: data.rows.length, categories }
  return cached
}
