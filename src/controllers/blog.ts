import type { Request, Response } from 'express'
import { query } from '../config/database'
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

export async function listBlogs(_req: Request, res: Response) {
  try {
    const rows = await query<BlogRow>(
      `SELECT slug, title, description, date, author, category, read_time, cover_image_url
       FROM blogs
       WHERE is_published = 1
       ORDER BY sort_order ASC, date DESC`
    )
    return successResponse(res, 200, 'Blogs fetched successfully', rows)
  } catch (err) {
    console.error('listBlogs error:', err)
    return errorResponse(res, 500, 'Failed to fetch blogs')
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
    if (!rows.length) return errorResponse(res, 404, 'Blog not found')

    const blog = rows[0]
    return successResponse(res, 200, 'Blog fetched successfully', {
      ...blog,
      content: typeof blog.content === 'string' ? JSON.parse(blog.content) : blog.content,
    })
  } catch (err) {
    console.error('getBlogBySlug error:', err)
    return errorResponse(res, 500, 'Failed to fetch blog')
  }
}
