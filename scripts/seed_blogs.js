/**
 * Seed script: upload blog images to S3 and insert all blog data into MySQL
 * Run: node scripts/seed_blogs.js
 */
require('dotenv').config()
const fs   = require('fs')
const path = require('path')
const mysql = require('mysql2/promise')
const { S3Client, PutObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3')

const APP_PATH    = path.join(__dirname, '../../meridiet-app')
const ASSETS_PATH = path.join(APP_PATH, 'assets/blogs')
const BLOGS_PATH  = path.join(APP_PATH, 'src/data/blogs.ts')

const S3 = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId:     process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
})
const BUCKET   = process.env.AWS_S3_BUCKET
const BASE_URL = process.env.AWS_S3_BASE_URL

// ── Parse blogs.ts without executing require() ──────────────────────────────
function parseBlogsTs() {
  let raw = fs.readFileSync(BLOGS_PATH, 'utf-8')

  // Strip everything before const BLOGS (type defs)
  raw = raw.replace(/^[\s\S]*?(?=const BLOGS)/, '')

  // Remove TypeScript annotation
  raw = raw.replace(/:\s*BlogPost\[\]/, '')

  // Replace coverImage require() with just the filename string
  raw = raw.replace(
    /coverImage:\s*require\(['"][^'"]*\/(blog-[^'"]+\.png)['"]\)/g,
    "coverImage: '$1'"
  )

  // Remove export default
  raw = raw.replace(/export default BLOGS/, '')

  // Remove trailing whitespace issues
  raw = raw.trim()

  // Evaluate in a controlled scope
  const fn = new Function(`${raw}; return BLOGS;`)
  return fn()
}

// ── Upload one image to S3 (skip if already exists) ──────────────────────────
async function uploadImage(filename) {
  const key      = `blogs/${filename}`
  const localPath = path.join(ASSETS_PATH, filename)

  if (!fs.existsSync(localPath)) {
    console.log(`  ⚠️  Image not found locally: ${filename}`)
    return null
  }

  // Check if already on S3
  try {
    await S3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }))
    console.log(`  ✓  Already on S3: ${filename}`)
    return `${BASE_URL}/${key}`
  } catch {
    // Not on S3, upload it
  }

  const buffer   = fs.readFileSync(localPath)
  await S3.send(new PutObjectCommand({
    Bucket:      BUCKET,
    Key:         key,
    Body:        buffer,
    ContentType: 'image/png',
  }))
  console.log(`  ⬆️  Uploaded: ${filename}`)
  return `${BASE_URL}/${key}`
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST,
    port:     parseInt(process.env.DB_PORT || '3306'),
    user:     process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl:      { rejectUnauthorized: false },
  })

  console.log('📚 Parsing blogs.ts...')
  const blogs = parseBlogsTs()
  console.log(`   Found ${blogs.length} blogs\n`)

  for (let i = 0; i < blogs.length; i++) {
    const blog = blogs[i]
    console.log(`[${i + 1}/${blogs.length}] ${blog.slug}`)

    // Upload image if present
    let coverImageUrl = null
    if (blog.coverImage) {
      coverImageUrl = await uploadImage(blog.coverImage)
    }

    // Upsert into DB
    await conn.execute(`
      INSERT INTO blogs
        (slug, title, description, date, author, category, read_time, cover_image_url, content, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title           = VALUES(title),
        description     = VALUES(description),
        date            = VALUES(date),
        author          = VALUES(author),
        category        = VALUES(category),
        read_time       = VALUES(read_time),
        cover_image_url = VALUES(cover_image_url),
        content         = VALUES(content),
        sort_order      = VALUES(sort_order)
    `, [
      blog.slug,
      blog.title,
      blog.description,
      blog.date,
      blog.author,
      blog.category,
      blog.readTime,
      coverImageUrl,
      JSON.stringify(blog.content),
      i,
    ])
    console.log(`  ✅ Saved\n`)
  }

  await conn.end()
  console.log('🎉 Blog seeding complete!')
}

main().catch(err => { console.error(err); process.exit(1) })
