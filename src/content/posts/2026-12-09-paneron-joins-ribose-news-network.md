---
title: Paneron joins the Ribose NewsML-G2 news network
description: Paneron.org now publishes dated news posts and emits a static NewsML-G2 feed at /news-data/newsml.xml.
date: 2026-12-09
canonicalPath: /blog/2026-12-09-paneron-joins-ribose-news-network
---

The Paneron website now includes a dated news section at `/blog/` backed by Astro content collections.

Alongside the HTML pages, the site build emits a static NewsML-G2 feed at `/news-data/newsml.xml` and per-article packages under `/news-data/articles/`. Each item links back to its canonical post URL on `https://www.paneron.org`.

The Ribose network hub (`www.ribose.com`) can ingest `/news-data/newsml.xml` at build time to syndicate posts published here with attribution and canonical links.
