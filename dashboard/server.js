#!/usr/bin/env node

const fs = require('fs')
const path = require('path')
const http = require('http')
const url = require('url')

const ROOT = path.resolve(__dirname, '..')
const SKILLS_DIR = path.join(ROOT, 'skills')
const TOOLS_CLI_DIR = path.join(ROOT, 'tools', 'clis')
const PUBLIC_DIR = path.join(__dirname, 'public')

const PORT = Number(process.env.PORT || 3030)

function readText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8')
  } catch {
    return ''
  }
}

function toVscodeFileUri(absPath) {
  const normalized = absPath.replace(/\\/g, '/')
  return `vscode://file/${normalized}`
}

function parseSkillMarkdown(md) {
  const trimmed = md.trimStart()
  let name = ''
  let description = ''

  if (trimmed.startsWith('---')) {
    const lines = trimmed.split(/\r?\n/)
    const endIndex = lines.findIndex((line, i) => i > 0 && line.trim() === '---')
    if (endIndex > 0) {
      const frontmatter = lines.slice(1, endIndex)
      for (const line of frontmatter) {
        const m = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/)
        if (!m) continue
        const key = m[1].trim()
        const value = m[2].trim()
        if (key === 'name') name = value
        if (key === 'description') description = value
      }
    }
  }

  if (!name) {
    const heading = md.match(/^#\s+(.+)$/m)
    name = heading ? heading[1].trim().toLowerCase().replace(/\s+/g, '-') : 'unknown-skill'
  }

  return { name, description }
}

function getSkills() {
  if (!fs.existsSync(SKILLS_DIR)) return []

  const dirs = fs.readdirSync(SKILLS_DIR, { withFileTypes: true })
  const items = []

  for (const dir of dirs) {
    if (!dir.isDirectory()) continue
    const slug = dir.name
    const skillFile = path.join(SKILLS_DIR, slug, 'SKILL.md')
    if (!fs.existsSync(skillFile)) continue

    const content = readText(skillFile)
    const meta = parseSkillMarkdown(content)

    items.push({
      id: `skill:${slug}`,
      type: 'skill',
      slug,
      name: meta.name || slug,
      title: meta.name || slug,
      description: meta.description || '',
      filePath: path.relative(ROOT, skillFile).replace(/\\/g, '/'),
      absolutePath: skillFile,
      vscodeUri: toVscodeFileUri(skillFile),
      content,
    })
  }

  items.sort((a, b) => a.title.localeCompare(b.title))
  return items
}

function parseToolSummary(jsContent) {
  const firstCommentLine = jsContent
    .split(/\r?\n/)
    .find((line) => line.trim().startsWith('//'))

  if (!firstCommentLine) return ''
  return firstCommentLine.replace(/^\s*\/\/\s?/, '').trim()
}

function getTools() {
  if (!fs.existsSync(TOOLS_CLI_DIR)) return []

  const files = fs.readdirSync(TOOLS_CLI_DIR, { withFileTypes: true })
  const items = []

  for (const file of files) {
    if (!file.isFile() || !file.name.endsWith('.js')) continue
    const slug = file.name.replace(/\.js$/, '')
    const abs = path.join(TOOLS_CLI_DIR, file.name)
    const content = readText(abs)

    items.push({
      id: `tool:${slug}`,
      type: 'tool',
      slug,
      name: slug,
      title: slug,
      description: parseToolSummary(content),
      filePath: path.relative(ROOT, abs).replace(/\\/g, '/'),
      absolutePath: abs,
      vscodeUri: toVscodeFileUri(abs),
      content,
    })
  }

  items.sort((a, b) => a.title.localeCompare(b.title))
  return items
}

function getAllItems() {
  return {
    skills: getSkills(),
    tools: getTools(),
  }
}

function filterItems(items, q) {
  if (!q) return items
  const needle = q.toLowerCase()
  return items.filter((item) => {
    return (
      item.title.toLowerCase().includes(needle) ||
      item.slug.toLowerCase().includes(needle) ||
      item.description.toLowerCase().includes(needle)
    )
  })
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function sendFile(res, filePath, contentType) {
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Not found')
    return
  }

  res.writeHead(200, { 'Content-Type': contentType })
  fs.createReadStream(filePath).pipe(res)
}

function handleApi(req, res) {
  const parsed = url.parse(req.url, true)
  const pathname = parsed.pathname || ''

  if (pathname === '/api/items') {
    const q = (parsed.query.q || '').toString().trim()
    const type = (parsed.query.type || 'all').toString().trim().toLowerCase()

    const all = getAllItems()
    let skills = all.skills
    let tools = all.tools

    if (type === 'skill' || type === 'skills') {
      tools = []
    } else if (type === 'tool' || type === 'tools') {
      skills = []
    }

    return sendJson(res, 200, {
      skills: filterItems(skills, q).map((i) => ({
        id: i.id,
        type: i.type,
        slug: i.slug,
        title: i.title,
        description: i.description,
        filePath: i.filePath,
      })),
      tools: filterItems(tools, q).map((i) => ({
        id: i.id,
        type: i.type,
        slug: i.slug,
        title: i.title,
        description: i.description,
        filePath: i.filePath,
      })),
    })
  }

  if (pathname.startsWith('/api/item/')) {
    const id = decodeURIComponent(pathname.replace('/api/item/', ''))
    const { skills, tools } = getAllItems()
    const item = [...skills, ...tools].find((x) => x.id === id)

    if (!item) {
      return sendJson(res, 404, { error: 'Item not found' })
    }

    return sendJson(res, 200, item)
  }

  return false
}

const server = http.createServer((req, res) => {
  if (!req.url) {
    res.writeHead(400)
    res.end('Bad request')
    return
  }

  if (req.url.startsWith('/api/')) {
    const handled = handleApi(req, res)
    if (handled !== false) return
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: 'API route not found' }))
    return
  }

  const parsed = url.parse(req.url)
  const pathname = parsed.pathname || '/'

  if (pathname === '/' || pathname === '/index.html') {
    sendFile(res, path.join(PUBLIC_DIR, 'index.html'), 'text/html; charset=utf-8')
    return
  }

  if (pathname === '/app.js') {
    sendFile(res, path.join(PUBLIC_DIR, 'app.js'), 'application/javascript; charset=utf-8')
    return
  }

  if (pathname === '/styles.css') {
    sendFile(res, path.join(PUBLIC_DIR, 'styles.css'), 'text/css; charset=utf-8')
    return
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('Not found')
})

server.listen(PORT, () => {
  console.log(`Dashboard running at http://localhost:${PORT}`)
})
