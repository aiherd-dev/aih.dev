# aih.dev

Source for [aih.dev](https://aih.dev/), the installation guide and interactive
examples for the [aih CLI and gateway](https://github.com/aiherd-dev/aih).
The browser viewer itself lives at [web.aiherd.dev/expose/](https://web.aiherd.dev/expose/).

The files in `public/` are served as written. There is no build step. Keep
pairing links and codes fictional. Only runnable commands get a copy button.
The setup tabs switch the host and laptop examples independently.

## Check locally

Serve only the public files.

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory public
```

In another terminal run the browser tests with Node 22 or later.

```sh
npm ci
npx playwright install chromium
npm test
```

Set `PLAYWRIGHT_CHANNEL=chrome` to use an installed Chrome. The local server
does not apply Cloudflare's security headers or redirects.

## Publish

Authenticate Wrangler to the Cloudflare account that owns the zone. The
`aih-dev-cli` Worker serves only the apex domain. Leave the separate
viewer subdomain route alone. After publishing, repeat the browser tests.

```sh
npx wrangler@4.176.0 deploy --dry-run
npx wrangler@4.176.0 deploy
npm test -- https://aih.dev/
```

The home page uses `no-transform` to prevent automatic analytics injection
under its self-only script policy. The Geist and Geist Mono variable fonts
are from Fontsource 5.3.1. Their OFL licenses are in `public/fonts/`.
