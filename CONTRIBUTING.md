# Contributing

Thanks for helping make README demos less painful.

## Setup

```bash
git clone https://github.com/averycraftlab/readme-film.git
cd readme-film
npm install
npx playwright install chromium
```

`ffmpeg` should be on your `PATH`.

## Develop

```bash
npm run build
npm test
node bin/readme-film.js record examples/web/index.html --script examples/web/readme-film.yaml --out /tmp/readme-film-demo
```

## Pull requests

- Keep storyboard changes small and documented in `README.md`
- Add or update tests for parser, compositor, or export behavior
- If you change the studio look, refresh `docs/assets/` by re-recording the examples
- Do not commit `node_modules` or temporary frame directories

## Code of conduct

Be direct, kind, and specific. Demo tools should make other people's work look good.
