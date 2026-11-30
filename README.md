# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Security headers

WishRadar configures HTTP security headers in `vercel.json` applying to all routes (`/(.*)`):

- **X-Content-Type-Options: nosniff** — Prevents browsers from MIME-sniffing responses away from the declared content-type.
- **Referrer-Policy: strict-origin-when-cross-origin** — Sends full referrer on same-origin requests, only origin on cross-origin HTTPS requests, and zero referrer on HTTPS-to-HTTP downgrades.
- **X-Frame-Options: DENY** — Disallows embedding WishRadar inside iframes on other domains to prevent clickjacking.
- **Permissions-Policy: camera=(), microphone=(), ...** — Explicitly disables browser device features not needed by the app.
- **Content-Security-Policy-Report-Only** — Monitors resource loading without breaking live functionality.

### Monitoring CSP Violations & Enforcing
1. **Reading Violations:** Open browser DevTools (`F12`), switch to the **Console** tab, and filter by `[Report Only]`. Any blocked scripts, fonts, or network targets will be logged with the violated directive.
2. **Switching to Enforcing Mode:** Once the console has zero CSP violation reports in production, edit `vercel.json` and rename:
   ```json
   "key": "Content-Security-Policy-Report-Only"
   ```
   to:
   ```json
   "key": "Content-Security-Policy"
   ```

