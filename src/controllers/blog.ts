import type { Request, Response } from 'express'
import { query, execute } from '../config/database'
import { successResponse, errorResponse } from '../utils/response'

interface BlogRow {
  id:              number
  slug:            string
  title:           string
  description:     string
  date:            string
  author:          string
  category:        string
  read_time:       string
  cover_image_url: string | null
  content:         string
  sort_order:      number
}

export async function listBlogs(req: Request, res: Response) {
  try {
    const rows = await query<BlogRow>(
      `SELECT slug, title, description, date, author, category, read_time, cover_image_url
       FROM blogs
       WHERE is_published = 1
       ORDER BY sort_order ASC, date DESC`
    )
    return successResponse(res, rows)
  } catch (err) {
    console.error('listBlogs error:', err)
    return errorResponse(res, 'Failed to fetch blogs', 500)
  }
}

export async function getBlogBySlug(req: Request, res: Response) {
  const { slug } = req.params
  try {
    const rows = await query<BlogRow>(
      `SELECT slug, title, description, date, author, category, read_time, cover_image_url, content
       FROM blogs
       WHERE slug = ? AND is_published = 1
       LIMIT 1`,
      [slug]
    )
    if (!rows.length) return errorResponse(res, 'Blog not found', 404)

    const blog = rows[0]
    return successResponse(res, {
      ...blog,
      content: typeof blog.content === 'string' ? JSON.parse(blog.content) : blog.content,
    })
  } catch (err) {
    console.error('getBlogBySlug error:', err)
    return errorResponse(res, 'Failed to fetch blog', 500)
  }
}
