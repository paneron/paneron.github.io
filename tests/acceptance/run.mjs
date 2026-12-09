#!/usr/bin/env node
// Acceptance suite for the standard-stack migration (issue #7).
// Zero-dependency: node:http etc. so it runs on a bare CI runner.
//
// Usage:
//   node tests/acceptance/run.mjs              build dist/ and run all checks
//   SKIP_BUILD=1 node tests/acceptance/run.mjs reuse existing dist/
//   BASE_URL=https://www.paneron.org node tests/acceptance/run.mjs --routes-only
//     (route/content checks against an arbitrary site — used for the
//      pre-migration baseline proof; skips build/theme/git checks)

import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'

const ROOT_DIR = process.cwd()
const DIST_DIR = path.join(ROOT_DIR, 'dist')

const args = new Set(process.argv.slice(2))
const skipBuild = args.has('--no-build') || process.env.SKIP_BUILD === '1'
const routesOnly = args.has('--routes-only') && Boolean(process.env.BASE_URL)

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2',
}

// Content markers are derived from the pre-migration site's own output so the
// suite proves content equivalence (baseline vs. migrated).
const ROUTES = [
  {
    path: '/',
    markers: [
      'Paneron aims to simplify collaborative structured data editing',
      'Download Paneron Desktop',
      'Read all release notes',
      'Extensions',
    ],
  },
]

let passed = 0
let failed = 0

function recordPass(label, detail = '') {
  passed += 1
  console.log(`PASS  ${label}${detail ? ` — ${detail}` : ''}`)
}

function recordFail(label, detail = '') {
  failed += 1
  console.error(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`)
}

const HTML_ENTITIES = {
  '\u0026amp;': '&',
  '\u0026lt;': '<',
  '\u0026gt;': '>',
  '\u0026quot;': '"',
  '\u0026#39;': "'",
  '\u0026#x27;': "'",
  '\u0026apos;': "'",
  '\u0026mdash;': '\u2014',
  '\u0026ndash;': '\u2013',
  '\u0026minus;': '\u2212',
  '\u0026nbsp;': ' ',
  '\u0026ensp;': ' ',
  '\u0026emsp;': ' ',
};

// Single-pass entity decode via lookup map: each match is consumed once, so a
// decoded '&' is never re-scanned (no double-unescaping).
function decodeEntities(text) {
  return text.replace(
    /\u0026(?:amp|lt|gt|quot|apos|nbsp|ensp|emsp|mdash|ndash|minus|#39|#x27);/g,
    (m) => HTML_ENTITIES[m] ?? m,
  );
}

// Strip markup with a hand-rolled scanner instead of a regex tag filter:
// honors quoted attribute values and drops script/style content (including
// end tags written like </script >).
function stripMarkup(html) {
  const lower = html.toLowerCase();
  const out = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      out.push(html.slice(i));
      break;
    }
    out.push(html.slice(i, lt), ' ');
    let j = lt + 1;
    let quote = null;
    while (j < html.length) {
      const c = html[j];
      if (quote) {
        if (c === quote) quote = null;
      } else if (c === '"' || c === "'") {
        quote = c;
      } else if (c === '>') {
        break;
      }
      j++;
    }
    let k = lt + 1;
    while (k < j && ' \t\r\n'.indexOf(html[k]) >= 0) k++;
    let e = k;
    while (e < j && ' \t\r\n/>'.indexOf(html[e]) < 0) e++;
    const name = lower.slice(k, e);
    let next = j + 1;
    if ((name === 'script' || name === 'style') && html[j - 1] !== '/') {
      const close = lower.indexOf('</' + name, j);
      next = close < 0 ? html.length : html.indexOf('>', close) + 1;
    }
    i = next;
  }
  return out.join('');
}

function htmlToText(html) {
  return decodeEntities(stripMarkup(html))
    .replace(/[\u2002\u2003\u00a0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitle(html) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return match ? htmlToText(match[1]) : ''
}

function walkFiles(dir, extFilter = null) {
  if (!fs.existsSync(dir)) return []
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, extFilter))
    } else if (!extFilter || full.endsWith(extFilter)) {
      results.push(full)
    }
  }
  return results
}

function resolveDistFile(urlPath) {
  const cleanPath = decodeURIComponent(urlPath.split('?')[0])
  const rel = cleanPath.replace(/^\/+/, '')

  const candidates = []
  if (rel === '') {
    candidates.push(path.join(DIST_DIR, 'index.html'))
  } else {
    candidates.push(path.join(DIST_DIR, rel))
    candidates.push(path.join(DIST_DIR, `${rel}.html`))
    candidates.push(path.join(DIST_DIR, rel, 'index.html'))
  }

  for (const candidate of candidates) {
    const resolved = path.resolve(candidate)
    if (!resolved.startsWith(DIST_DIR)) continue
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      return { filePath: resolved, status: 200 }
    }
  }

  const notFoundPath = path.join(DIST_DIR, '404.html')
  if (fs.existsSync(notFoundPath) && fs.statSync(notFoundPath).isFile()) {
    return { filePath: notFoundPath, status: 404 }
  }

  return { filePath: null, status: 404 }
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const { filePath, status } = resolveDistFile(req.url || '/')
      if (!filePath) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Not Found')
        return
      }
      const ext = path.extname(filePath).toLowerCase()
      const contentType = MIME_TYPES[ext] || 'application/octet-stream'
      res.writeHead(status, { 'Content-Type': contentType })
      fs.createReadStream(filePath).pipe(res)
    })

    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      resolve({ server, baseUrl: `http://127.0.0.1:${address.port}` })
    })
  })
}

async function runBuildCheck() {
  if (skipBuild) {
    if (fs.existsSync(DIST_DIR)) {
      recordPass('build', 'skipped (--no-build / SKIP_BUILD=1), reusing existing dist/')
      return true
    }
    recordFail('build', 'skipped build requested, but dist/ does not exist')
    return false
  }

  const result = spawnSync('npm', ['run', 'build'], {
    cwd: ROOT_DIR,
    stdio: 'pipe',
    encoding: 'utf8',
    shell: process.platform === 'win32',
  })

  if (result.status === 0 && fs.existsSync(DIST_DIR)) {
    recordPass('build', 'npm run build succeeded')
    return true
  }

  const stderr = (result.stderr || result.stdout || '').trim().split('\n').slice(-10).join('\n')
  recordFail('build', `npm run build exited with ${result.status}\n${stderr}`)
  return false
}

async function runRouteChecks(baseUrl) {
  for (const route of ROUTES) {
    const url = `${baseUrl}${route.path}`
    try {
      const res = await fetch(url)
      if (res.status !== 200) {
        recordFail(`route ${route.path}`, `expected HTTP 200, got ${res.status}`)
        continue
      }
      const html = await res.text()
      const title = extractTitle(html)
      if (!title) {
        recordFail(`route ${route.path}`, 'missing or empty <title>')
        continue
      }
      const text = htmlToText(html)
      const missingMarkers = route.markers.filter((m) => !text.includes(m))
      if (missingMarkers.length > 0) {
        recordFail(
          `route ${route.path}`,
          `missing content markers: ${missingMarkers.map((m) => JSON.stringify(m)).join(', ')}`
        )
        continue
      }
      recordPass(`route ${route.path}`, `200, title="${title}"`)
    } catch (err) {
      recordFail(`route ${route.path}`, err.message)
    }
  }

  // Unknown path must yield 404 + 404.html content
  try {
    const unknownPath = '/this-route-does-not-exist-acceptance-check'
    const res = await fetch(`${baseUrl}${unknownPath}`)
    const body = await res.text()
    const notFoundFile = path.join(DIST_DIR, '404.html')
    const has404File = fs.existsSync(notFoundFile)
    const expected404 = has404File ? fs.readFileSync(notFoundFile, 'utf8') : ''

    if (res.status !== 404) {
      recordFail(`route ${unknownPath} (404)`, `expected HTTP 404, got ${res.status}`)
    } else if (routesOnly) {
      // Baseline mode: the old stack never emitted dist/404.html
      // (GitHub Pages serves its own 404 page), so only the status is checked.
      recordPass(`route ${unknownPath} (404)`, '404 status (baseline: no 404.html to compare)')
    } else if (!has404File || body !== expected404) {
      recordFail(`route ${unknownPath} (404)`, 'response did not serve dist/404.html')
    } else {
      recordPass(`route ${unknownPath} (404)`, '404 status with dist/404.html fallback')
    }
  } catch (err) {
    recordFail('route 404 fallback', err.message)
  }
}

async function runSitemapChecks(baseUrl) {
  // Pre-existing URL /sitemap.xml must keep returning 200 (URL preservation).
  try {
    const res = await fetch(`${baseUrl}/sitemap.xml`)
    const body = await res.text()
    if (res.status !== 200) {
      recordFail('sitemap: /sitemap.xml', `expected HTTP 200, got ${res.status}`)
    } else if (!body.includes('<urlset') || !body.includes('<loc>')) {
      recordFail('sitemap: /sitemap.xml', 'body is not a sitemap urlset')
    } else {
      recordPass('sitemap: /sitemap.xml', 'pre-existing sitemap URL preserved')
    }
  } catch (err) {
    recordFail('sitemap: /sitemap.xml', err.message)
  }

  // @astrojs/sitemap output only exists in the Astro build — proves the new
  // build is the one being served.
  try {
    const res = await fetch(`${baseUrl}/sitemap-index.xml`)
    const body = await res.text()
    if (res.status !== 200 || !body.includes('<sitemapindex')) {
      recordFail('sitemap: /sitemap-index.xml', `expected 200 + sitemapindex, got ${res.status}`)
    } else {
      recordPass('sitemap: /sitemap-index.xml', 'Astro sitemap index present (new build proof)')
    }
  } catch (err) {
    recordFail('sitemap: /sitemap-index.xml', err.message)
  }
}

async function runNewsmlChecks(baseUrl) {
  const feedPath = path.join(DIST_DIR, 'news-data', 'newsml.xml')
  if (!fs.existsSync(feedPath)) {
    recordFail('newsml: dist/news-data/newsml.xml', 'missing dist/news-data/newsml.xml')
    return
  }
  try {
    const res = await fetch(`${baseUrl}/news-data/newsml.xml`)
    const body = await res.text()
    if (res.status !== 200 || !body.includes('<newsMessage')) {
      recordFail('newsml: /news-data/newsml.xml', `expected 200 + newsMessage, got ${res.status}`)
    } else {
      recordPass('newsml: /news-data/newsml.xml', 'NewsML-G2 feed present')
    }
  } catch (err) {
    recordFail('newsml: /news-data/newsml.xml', err.message)
  }
}

async function runThemeChecks(baseUrl) {
  // 1. Theme toggle control in header
  try {
    const res = await fetch(`${baseUrl}/`)
    const html = await res.text()
    const headerMatch = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/i)
    const headerHtml = headerMatch ? headerMatch[0] : ''
    const hasToggle =
      Boolean(headerHtml) &&
      (/theme-toggle/i.test(headerHtml) ||
        /aria-label=["'][^"']*(?:dark|light|theme)[^"']*["']/i.test(headerHtml))

    if (hasToggle) {
      recordPass('theme: toggle in header', 'theme toggle control found in <header>')
    } else {
      recordFail('theme: toggle in header', 'no theme toggle control found in <header>')
    }
  } catch (err) {
    recordFail('theme: toggle in header', err.message)
  }

  // 2. Dark-theme CSS selectors in built output (.dark or [data-theme="dark"])
  try {
    const cssFiles = walkFiles(DIST_DIR, '.css')
    const htmlFiles = walkFiles(DIST_DIR, '.html')
    const darkSelectorRe = /(\.dark\b|\[data-theme\s*=\s*["']?dark["']?\])/

    let matchedSource = null
    for (const file of cssFiles) {
      const content = fs.readFileSync(file, 'utf8')
      if (darkSelectorRe.test(content)) {
        matchedSource = path.relative(ROOT_DIR, file)
        break
      }
    }

    if (!matchedSource) {
      for (const file of htmlFiles) {
        const content = fs.readFileSync(file, 'utf8')
        const styles = [...content.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
        if (styles.some((m) => darkSelectorRe.test(m[1]))) {
          matchedSource = `${path.relative(ROOT_DIR, file)} (<style>)`
          break
        }
      }
    }

    if (matchedSource) {
      recordPass('theme: dark CSS', `dark theme selector found in ${matchedSource}`)
    } else {
      recordFail('theme: dark CSS', 'no .dark or [data-theme="dark"] selector found in dist/ CSS')
    }
  } catch (err) {
    recordFail('theme: dark CSS', err.message)
  }
}

function runGitTrackedBuildCheck() {
  try {
    const tracked = execFileSync('git', ['ls-files'], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .filter(Boolean)

    const forbidden = tracked.filter((f) =>
      /^(dist|\.astro|node_modules)(\/|$)/.test(f)
    )

    if (forbidden.length === 0) {
      recordPass('git: no committed build output', '0 tracked files under dist/, .astro/, node_modules/')
    } else {
      recordFail(
        'git: no committed build output',
        `found tracked build files: ${forbidden.slice(0, 10).join(', ')}`
      )
    }
  } catch (err) {
    recordFail('git: no committed build output', err.message)
  }
}

async function main() {
  console.log('Running acceptance tests...\n')

  if (routesOnly) {
    const baseUrl = process.env.BASE_URL.replace(/\/$/, '')
    console.log(`Baseline mode: route checks against ${baseUrl}\n`)
    await runRouteChecks(baseUrl)
  } else {
    const buildOk = await runBuildCheck()

    if (buildOk) {
      const { server, baseUrl } = await startStaticServer()
      try {
        await runRouteChecks(baseUrl)
        await runSitemapChecks(baseUrl)
        await runNewsmlChecks(baseUrl)
        await runThemeChecks(baseUrl)
      } finally {
        await new Promise((resolve) => server.close(resolve))
      }
    }

    runGitTrackedBuildCheck()
  }

  const total = passed + failed
  console.log(`\nSummary: ${passed}/${total} passed, ${failed} failed`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
