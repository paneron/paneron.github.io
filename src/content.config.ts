import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Dated markdown posts — groundwork for the newsmlg2 spoke emission (issue #6).
// `date` and typed frontmatter are what the emission consumes.
const posts = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/posts',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    canonicalPath: z.string(),
    schemaType: z.string().optional(),
  }),
});

export const collections = { posts };
