import { cache } from 'react'
import { revalidateTag, unstable_cache } from 'next/cache'
import { getDb } from '@/db'
import { posts } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'

export type PostMeta = {
  slug: string
  title: string
  date: string
  excerpt?: string
  category?: string
  coverColor?: string
  coverImage?: string
  published?: boolean
}

export type Post = PostMeta & { content: string }

// Public pages share one cached snapshot of the published posts, so page views
// query the database at most once per window instead of on every request.
// Admin edits expire the snapshot at once through revalidatePublishedPosts();
// the window only bounds how long a change made outside the admin takes to appear.
const PUBLISHED_POSTS_TAG = 'published-posts'
const PUBLISHED_POSTS_REVALIDATE_SECONDS = 3600

type PublishedEntry = { meta: PostMeta; content: string }

const getPublishedSnapshot = unstable_cache(
  async (): Promise<PublishedEntry[]> => {
    // Public readers must never share the admin query that includes drafts.
    const rows = await getDb().select().from(posts).where(eq(posts.published, true)).orderBy(desc(posts.date))
    return rows.map(row => ({ meta: rowToMeta(row), content: row.content }))
  },
  ['published-posts-snapshot'],
  { tags: [PUBLISHED_POSTS_TAG], revalidate: PUBLISHED_POSTS_REVALIDATE_SECONDS },
)

// generateMetadata and the page read the snapshot once per request.
const readPublishedSnapshot = cache(getPublishedSnapshot)

export async function getPublishedPosts(): Promise<PostMeta[]> {
  return (await readPublishedSnapshot()).map(entry => entry.meta)
}

export async function getPublishedPost(slug: string): Promise<Post> {
  const entry = (await readPublishedSnapshot()).find(({ meta }) => meta.slug === slug)
  if (!entry) throw new Error(`Post not found: ${slug}`)
  return { ...entry.meta, content: entry.content }
}

// Every route that creates, edits or deletes a post must call this after the write.
export function revalidatePublishedPosts(): void {
  revalidateTag(PUBLISHED_POSTS_TAG, { expire: 0 })
}

export async function getAllPosts(): Promise<PostMeta[]> {
  const db = getDb()
  const rows = await db
    .select()
    .from(posts)
    .orderBy(desc(posts.date))
  return rows.map(rowToMeta)
}

export async function getPost(slug: string): Promise<Post> {
  const db = getDb()
  const [row] = await db.select().from(posts).where(eq(posts.slug, slug))
  if (!row) throw new Error(`Post not found: ${slug}`)
  return { ...rowToMeta(row), content: row.content }
}

export async function getAllSlugs(): Promise<string[]> {
  const db = getDb()
  const rows = await db.select({ slug: posts.slug }).from(posts).where(eq(posts.published, true))
  return rows.map(r => r.slug)
}

export async function writePost(slug: string, data: Omit<Post, 'slug'>): Promise<void> {
  const db = getDb()
  const values = {
    slug,
    title: data.title,
    date: data.date,
    excerpt: data.excerpt ?? null,
    category: data.category ?? null,
    coverColor: data.coverColor ?? null,
    coverImage: data.coverImage ?? null,
    content: data.content,
    published: data.published !== false,
    updatedAt: new Date(),
  }
  await db
    .insert(posts)
    .values(values)
    .onConflictDoUpdate({ target: posts.slug, set: values })
}

export async function deletePost(slug: string): Promise<void> {
  const db = getDb()
  await db.delete(posts).where(eq(posts.slug, slug))
}

function rowToMeta(row: typeof posts.$inferSelect): PostMeta {
  return {
    slug: row.slug,
    title: row.title,
    date: row.date,
    excerpt: row.excerpt ?? undefined,
    category: row.category ?? undefined,
    coverColor: row.coverColor ?? undefined,
    coverImage: row.coverImage ?? undefined,
    published: row.published,
  }
}
