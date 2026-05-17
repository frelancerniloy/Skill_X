const searchInput = document.getElementById('searchInput')
const skillsTab = document.getElementById('skillsTab')
const toolsTab = document.getElementById('toolsTab')
const listHeading = document.getElementById('listHeading')
const itemsList = document.getElementById('itemsList')
const skillsCount = document.getElementById('skillsCount')
const toolsCount = document.getElementById('toolsCount')
const sidebarPanel = document.getElementById('sidebarPanel')
const sidebarToggle = document.getElementById('sidebarToggle')
const sidebarScrim = document.getElementById('sidebarScrim')
const mobileBrowseBtn = document.getElementById('mobileBrowseBtn')

const emptyState = document.getElementById('emptyState')
const detailPanel = document.getElementById('detailPanel')
const detailType = document.getElementById('detailType')
const detailTitle = document.getElementById('detailTitle')
const detailPath = document.getElementById('detailPath')
const detailDescription = document.getElementById('detailDescription')
const detailContent = document.getElementById('detailContent')
const copyInstructionsBtn = document.getElementById('copyInstructionsBtn')
const copyStatus = document.getElementById('copyStatus')

let selectedId = null
let activeTab = 'skills'
let selectedContent = ''

function isMobileViewport() {
  return window.innerWidth <= 720
}

function setMobileSidebarOpen(isOpen) {
  const shouldOpen = isMobileViewport() && isOpen
  sidebarPanel.classList.toggle('is-open', shouldOpen)
  sidebarScrim.classList.toggle('hidden', !shouldOpen)
  sidebarToggle.setAttribute('aria-expanded', String(shouldOpen))
  mobileBrowseBtn.setAttribute('aria-expanded', String(shouldOpen))
}

function syncSidebarForViewport() {
  setMobileSidebarOpen(false)
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderInline(text) {
  let out = escapeHtml(text)
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>')
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>')
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
  return out
}

function markdownToHtml(md) {
  const lines = md.split(/\r?\n/)
  const html = []
  let inCode = false
  let codeBuffer = []
  let inUl = false
  let inOl = false
  let inTable = false

  function closeLists() {
    if (inUl) {
      html.push('</ul>')
      inUl = false
    }
    if (inOl) {
      html.push('</ol>')
      inOl = false
    }
  }

  function closeTable() {
    if (inTable) {
      html.push('</tbody></table>')
      inTable = false
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    if (line.trim().startsWith('```')) {
      closeLists()
      closeTable()
      if (!inCode) {
        inCode = true
        codeBuffer = []
      } else {
        html.push(`<pre><code>${escapeHtml(codeBuffer.join('\n'))}</code></pre>`)
        inCode = false
      }
      continue
    }

    if (inCode) {
      codeBuffer.push(line)
      continue
    }

    if (!line.trim()) {
      closeLists()
      closeTable()
      continue
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/)
    if (heading) {
      closeLists()
      closeTable()
      const level = heading[1].length
      html.push(`<h${level}>${renderInline(heading[2])}</h${level}>`)
      continue
    }

    const tableRow = line.trim().startsWith('|') && line.trim().endsWith('|')
    if (tableRow) {
      closeLists()
      const cells = line
        .trim()
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())

      const next = lines[i + 1] || ''
      const isDivider = /^\|(?:\s*:?-+:?\s*\|)+\s*$/.test(next.trim())

      if (!inTable) {
        if (isDivider) {
          html.push('<table><thead>')
          html.push(`<tr>${cells.map((c) => `<th>${renderInline(c)}</th>`).join('')}</tr>`)
          html.push('</thead><tbody>')
          inTable = true
          i++
        } else {
          html.push(`<p>${renderInline(line)}</p>`)
        }
      } else {
        html.push(`<tr>${cells.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`)
      }
      continue
    }

    closeTable()

    const unordered = line.match(/^\s*[-*]\s+(.+)$/)
    if (unordered) {
      if (inOl) {
        html.push('</ol>')
        inOl = false
      }
      if (!inUl) {
        html.push('<ul>')
        inUl = true
      }
      const todo = unordered[1].match(/^\[( |x|X)\]\s+(.+)$/)
      if (todo) {
        const checked = todo[1].toLowerCase() === 'x' ? ' checked' : ''
        html.push(`<li><label><input type="checkbox" disabled${checked}> ${renderInline(todo[2])}</label></li>`)
      } else {
        html.push(`<li>${renderInline(unordered[1])}</li>`)
      }
      continue
    }

    const ordered = line.match(/^\s*(\d+)\.\s+(.+)$/)
    if (ordered) {
      if (inUl) {
        html.push('</ul>')
        inUl = false
      }
      if (!inOl) {
        html.push('<ol>')
        inOl = true
      }
      html.push(`<li>${renderInline(ordered[2])}</li>`)
      continue
    }

    closeLists()
    html.push(`<p>${renderInline(line)}</p>`)
  }

  if (inCode) {
    html.push(`<pre><code>${escapeHtml(codeBuffer.join('\n'))}</code></pre>`)
  }
  closeLists()
  closeTable()

  return html.join('')
}

function debounce(fn, delay) {
  let timer = null
  return function (...args) {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), delay)
  }
}

async function fetchItems(q = '') {
  const params = new URLSearchParams()
  if (q.trim()) params.set('q', q.trim())

  const res = await fetch(`/api/items?${params.toString()}`)
  if (!res.ok) throw new Error('Failed to load items')
  return res.json()
}

async function fetchItemDetail(id) {
  const res = await fetch(`/api/item/${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error('Failed to load detail')
  return res.json()
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text)
    return
  }

  const tempArea = document.createElement('textarea')
  tempArea.value = text
  tempArea.setAttribute('readonly', 'true')
  tempArea.style.position = 'absolute'
  tempArea.style.left = '-9999px'
  document.body.appendChild(tempArea)
  tempArea.select()
  document.execCommand('copy')
  document.body.removeChild(tempArea)
}

function renderListItem(item) {
  const li = document.createElement('li')
  const button = document.createElement('button')
  button.className = 'item-btn'
  if (selectedId === item.id) button.classList.add('active')

  const title = document.createElement('span')
  title.className = 'item-title'
  title.textContent = item.title

  button.appendChild(title)
  button.addEventListener('click', () => showDetail(item.id))

  li.appendChild(button)
  return li
}

function setActiveTab(nextTab) {
  activeTab = nextTab
  const skillsActive = activeTab === 'skills'
  skillsTab.classList.toggle('active', skillsActive)
  toolsTab.classList.toggle('active', !skillsActive)
  skillsTab.setAttribute('aria-selected', String(skillsActive))
  toolsTab.setAttribute('aria-selected', String(!skillsActive))
  listHeading.textContent = skillsActive ? 'Skills' : 'Tools'
  refreshLists()
}

function renderLists(data) {
  const skills = data.skills || []
  const tools = data.tools || []
  skillsCount.textContent = String(skills.length)
  toolsCount.textContent = String(tools.length)

  const activeItems = activeTab === 'skills' ? skills : tools
  itemsList.innerHTML = ''

  for (const item of activeItems) {
    itemsList.appendChild(renderListItem(item))
  }

  if (activeItems.length === 0) {
    const li = document.createElement('li')
    li.className = 'empty-list'
    li.textContent = activeTab === 'skills' ? 'No skills found' : 'No tools found'
    itemsList.appendChild(li)
  }
}

async function refreshLists() {
  try {
    const data = await fetchItems(searchInput.value)
    renderLists(data)
  } catch (err) {
    itemsList.innerHTML = '<li class="empty-list">Failed to load items</li>'
  }
}

async function showDetail(id) {
  try {
    const item = await fetchItemDetail(id)
    selectedId = id
    selectedContent = item.content || ''

    detailType.textContent = item.type.toUpperCase()
    detailTitle.textContent = item.title
    detailPath.textContent = item.filePath
    detailDescription.textContent = item.description || 'No short description available.'
    detailContent.innerHTML = markdownToHtml(item.content || '')
    copyInstructionsBtn.disabled = !selectedContent
    copyStatus.textContent = ''

    emptyState.classList.add('hidden')
    detailPanel.classList.remove('hidden')

    if (isMobileViewport()) {
      setMobileSidebarOpen(false)
    }

    await refreshLists()
  } catch {
    detailTitle.textContent = 'Failed to load detail'
    detailDescription.textContent = 'Please try again.'
    detailContent.innerHTML = ''
    selectedContent = ''
    copyInstructionsBtn.disabled = true
    copyStatus.textContent = ''
    emptyState.classList.add('hidden')
    detailPanel.classList.remove('hidden')
  }
}

searchInput.addEventListener(
  'input',
  debounce(() => {
    refreshLists()
  }, 180)
)

skillsTab.addEventListener('click', () => setActiveTab('skills'))
sidebarToggle.addEventListener('click', () => {
  setMobileSidebarOpen(false)
})
mobileBrowseBtn.addEventListener('click', () => {
  setMobileSidebarOpen(true)
})
sidebarScrim.addEventListener('click', () => {
  setMobileSidebarOpen(false)
})
copyInstructionsBtn.addEventListener('click', async () => {
  if (!selectedContent) return

  try {
    await copyTextToClipboard(selectedContent)
    copyStatus.textContent = 'Copied'
    copyInstructionsBtn.classList.add('copied')
    window.setTimeout(() => {
      copyStatus.textContent = ''
      copyInstructionsBtn.classList.remove('copied')
    }, 1400)
  } catch {
    copyStatus.textContent = 'Copy failed'
    window.setTimeout(() => {
      copyStatus.textContent = ''
    }, 1400)
  }
})

toolsTab.addEventListener('click', () => setActiveTab('tools'))

window.addEventListener('resize', syncSidebarForViewport)

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    setMobileSidebarOpen(false)
  }
})

syncSidebarForViewport()

refreshLists()
