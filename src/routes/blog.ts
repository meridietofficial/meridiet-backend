import { Router } from 'express'
import { listBlogs, getBlogBySlug } from '../controllers/blog'

export const blogRouter = Router()

blogRouter.get('/',      listBlogs)
blogRouter.get('/:slug', getBlogBySlug)
