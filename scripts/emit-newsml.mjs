import { readFileSync } from 'node:fs';
import { load as yamlLoad } from 'js-yaml';
import { marked } from 'marked';
import { emitNewsml, loadMarkdownPosts, validateOutput } from 'newsmlg2';

const cfg = yamlLoad(readFileSync('spoke.yaml', 'utf8'));
// The canonical must be the page's final URL. Astro builds directory pages
// (`/blog/<date>-<slug>/`), and newsmlg2's derived canonical has no trailing
// slash, so the host 301s it — set it explicitly.
const base = cfg.base.replace(/\/$/, '');
const postsPath = cfg.postsPath ?? 'blog';
const posts = loadMarkdownPosts({ contentDir: cfg.contentDir }).map((post) => ({
  ...post,
  canonical: `${base}/${postsPath}/${post.date}-${post.slug}/`,
}));
const n = emitNewsml({
  spoke: {
    id: cfg.id,
    name: cfg.name,
    base: cfg.base,
    guidPrefix: cfg.guidPrefix,
    postsPath,
  },
  posts,
  outDir: cfg.outDir,
  renderBody: (md) => marked.parse(md, { async: false }),
});
const errors = validateOutput(cfg.outDir, { guidPrefix: cfg.guidPrefix });
if (errors.length) {
  for (const e of errors) console.error(`newsml: ${e}`);
  process.exit(1);
}
console.log(`newsml: ${n} item(s) -> ${cfg.outDir}`);
