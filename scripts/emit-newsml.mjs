import { readFileSync } from 'node:fs';
import { load as yamlLoad } from 'js-yaml';
import { marked } from 'marked';
import { emitNewsml, loadMarkdownPosts, validateOutput } from 'newsmlg2';

const cfg = yamlLoad(readFileSync('spoke.yaml', 'utf8'));
const n = emitNewsml({
  spoke: {
    id: cfg.id,
    name: cfg.name,
    base: cfg.base,
    ...(cfg.postsPath ? { postsPath: cfg.postsPath } : {}),
  },
  posts: loadMarkdownPosts({ contentDir: cfg.contentDir }),
  outDir: cfg.outDir,
  renderBody: (md) => marked.parse(md, { async: false }),
});
const errors = validateOutput(cfg.outDir);
if (errors.length) {
  for (const e of errors) console.error(`newsml: ${e}`);
  process.exit(1);
}
console.log(`newsml: ${n} item(s) -> ${cfg.outDir}`);
