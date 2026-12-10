import { Router } from 'express'
import { expandUrlHandler, proxyImageHandler } from '../controllers/utils'

export const utilsRouter = Router()
utilsRouter.get('/expand-url', expandUrlHandler)
utilsRouter.get('/proxy-image', proxyImageHandler)
