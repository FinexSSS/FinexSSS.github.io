# finexsss.github.io

My portfolio: [finexsss.github.io](https://finexsss.github.io).

A static Next.js 16 site (App Router, TypeScript, Tailwind CSS 4) exported to plain HTML and
deployed to GitHub Pages by GitHub Actions. Project case studies live in one typed file,
[`src/content/projects.ts`](src/content/projects.ts), and each gets its own pre-rendered page.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # static site in out/
```

The drifting Bangla letters in the hero are a small canvas component that pauses in background
tabs and stays still for visitors who prefer reduced motion.
