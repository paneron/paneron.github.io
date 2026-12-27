import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { validateOutput } from 'newsmlg2';

const POSTS_DIR = 'src/content/posts';
const OUT_DIR = 'dist/news-data';
const BASE_URL = 'https://www.paneron.org';
const DATED_POST_RE = /^(\d{4}-\d{2}-\d{2})-(.+)\.(md|adoc)$/;

function walkFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function getDatedPosts() {
  return readdirSync(POSTS_DIR)
    .filter((name) => DATED_POST_RE.test(name))
    .sort()
    .map((name) => {
      const [, date, slug] = name.match(DATED_POST_RE);
      return { name, id: `${date}-${slug}` };
    });
}

describe('NewsML-G2 spoke emission', () => {
  it('builds the site and emits a valid, deterministic NewsML-G2 feed', () => {
    execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });

    // 1. validateOutput returns []
    assert.deepStrictEqual(validateOutput(OUT_DIR), []);

    // 2. At least one dated post, one article package per post, and one <newsItem> per post
    const posts = getDatedPosts();
    assert.ok(posts.length >= 1, 'expected at least one dated post in src/content/posts');

    const articlesDir = join(OUT_DIR, 'articles');
    const emittedPackages = readdirSync(articlesDir).sort();
    assert.deepStrictEqual(
      emittedPackages,
      posts.map((p) => p.id),
    );

    for (const post of posts) {
      assert.ok(existsSync(join(articlesDir, post.id, 'newsml.xml')));
      assert.ok(existsSync(join(articlesDir, post.id, 'body.md')));
    }

    const feedXml = readFileSync(join(OUT_DIR, 'newsml.xml'), 'utf8');
    const newsItems = feedXml.match(/<newsItem\b/g) ?? [];
    assert.strictEqual(newsItems.length, posts.length);

    // 3. Every canonical equals https://www.paneron.org/blog/<date>-<slug>/
    //    (the page's final URL, no redirect) and matching built page
    //    dist/blog/<date>-<slug>/index.html exists
    const canonicals = [...feedXml.matchAll(/<link\s+rel="irel:canonical"\s+href="([^"]+)"/g)].map(
      (m) => m[1],
    );
    const expectedCanonicals = posts.map((p) => `${BASE_URL}/blog/${p.id}/`);
    assert.deepStrictEqual(canonicals.slice().sort(), expectedCanonicals.slice().sort());

    for (const post of posts) {
      assert.ok(
        existsSync(join('dist', 'blog', post.id, 'index.html')),
        `missing built page dist/blog/${post.id}/index.html`,
      );
    }

    // 4. Listing page is built and links every post
    const listingPath = join('dist', 'blog', 'index.html');
    assert.ok(existsSync(listingPath), 'missing built listing page dist/blog/index.html');
    const listingHtml = readFileSync(listingPath, 'utf8');
    for (const post of posts) {
      assert.ok(
        listingHtml.includes(`/blog/${post.id}`),
        `listing page does not link /blog/${post.id}`,
      );
    }

    // 4b. Acceptance checks for product launch post (issue #10)
    const internalSlugRe = /joins-ribose-news-network|ribose-news-network/i;
    assert.ok(
      posts.every((p) => !internalSlugRe.test(p.id)),
      'internal network-membership post must not exist in src/content/posts',
    );
    assert.ok(!internalSlugRe.test(feedXml), 'internal post must not appear in newsml.xml');
    assert.ok(!internalSlugRe.test(listingHtml), 'internal post must not appear in /blog');
    assert.ok(
      !existsSync(join('dist', 'blog', '2026-12-09-paneron-joins-ribose-news-network')),
      'old internal post directory must not exist in dist/blog',
    );

    const headlineCanonicalMatch = feedXml.match(/<link\s+rel="irel:canonical"\s+href="([^"]+)"/);
    assert.ok(headlineCanonicalMatch, 'feed must have a headline canonical link');
    assert.strictEqual(
      headlineCanonicalMatch[1],
      `${BASE_URL}/blog/2026-12-09-introducing-paneron/`,
    );
    assert.ok(
      listingHtml.includes('Paneron: a platform for structured registers with full history'),
      'listing page must show product launch post title',
    );

    // 5. Re-emitting produces byte-identical output (determinism)
    const beforeFiles = walkFiles(OUT_DIR);
    const beforeBytes = new Map(beforeFiles.map((f) => [f, readFileSync(f)]));

    execFileSync('node', ['scripts/emit-newsml.mjs'], { stdio: 'inherit' });

    const afterFiles = walkFiles(OUT_DIR);
    assert.deepStrictEqual(afterFiles, beforeFiles);
    for (const f of afterFiles) {
      assert.strictEqual(
        Buffer.compare(beforeBytes.get(f), readFileSync(f)),
        0,
        `non-deterministic output in ${f}`,
      );
    }
  });
});
