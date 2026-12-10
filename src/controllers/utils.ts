import { Request, Response } from 'express'
import { S3_BASE_URL } from '../config/s3'

export async function expandUrlHandler(req: Request, res: Response): Promise<void> {
  const { url } = req.query
  if (!url || typeof url !== 'string') {
    res.status(400).json({ success: false, message: 'Missing url parameter' })
    return
  }

  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    })
    // response.url is the final URL after following the full redirect chain
    res.json({ success: true, data: { url: response.url } })
  } catch {
    res.status(500).json({ success: false, message: 'Failed to expand URL' })
  }
}

// GET /api/v1/utils/proxy-image?url=<s3-url>
// Proxies S3 images server-side so the browser can embed them in a canvas without CORS issues.
export async function proxyImageHandler(req: Request, res: Response): Promise<void> {
  const { url } = req.query
  if (!url || typeof url !== 'string') {
    res.status(400).json({ success: false, message: 'Missing url parameter' })
    return
  }

  // Only proxy our own S3 bucket — never act as an open proxy
  if (!url.startsWith(S3_BASE_URL)) {
    res.status(403).json({ success: false, message: 'URL not allowed' })
    return
  }

  try {
    const upstream = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!upstream.ok) {
      res.status(upstream.status).json({ success: false, message: 'Upstream fetch failed' })
      return
    }
    const contentType = upstream.headers.get('content-type') ?? 'application/octet-stream'
    const buffer = await upstream.arrayBuffer()
    res.setHeader('Content-Type', contentType)
    res.setHeader('Cache-Control', 'public, max-age=86400')
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.status(200).send(Buffer.from(buffer))
  } catch {
    res.status(500).json({ success: false, message: 'Failed to proxy image' })
  }
}
