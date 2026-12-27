# Sign-in pages use classic Company branding with custom CSS

The Microsoft-hosted sign-in pages (the email view and the one-time code view) are branded with the External ID tenant's classic **Company branding** and a custom CSS file, `branding/entra/custom.css`. It is versioned in the repo and uploaded by hand ([runbook](../entra-branding.md)). The CSS styles only Microsoft's `ext-*` hooks and plain elements. It sets colour, typography, borders, radius, shadow, padding and size, and none of the layout properties Microsoft is deprecating for workforce tenants (`display`, `margin`, `position`, `transform`, `opacity` and the rest). It uses system fonts: `system-ui` for text and a system serif stack for the title, in place of DM Sans and Newsreader. The wordmark keeps Newsreader because it is drawn into the banner logo image. The goal is a page that keeps working if Microsoft tightens the rules, not a pixel copy of `/login`.

Two exceptions are deliberate. `.ext-button-item` and `.ext-header-description` are `ext-*` hooks in Microsoft's markup that its CSS reference does not list. They only make the primary button full width and style the subtitle. If they go away, the button goes back to its natural width and nothing breaks. Rules use `!important` where Microsoft sets the same property with generated atomic classes or inline styles, so the result does not depend on stylesheet order.

## Considered Options

- **The modern Fluent experience with Basic or Advanced styling (design tokens).** It went into preview on 2026-12-07, just before the family launch. Turning on the preview moves every flow in the tenant to Fluent, and custom CSS is then ignored. Custom fonts and custom HTML need a custom domain, which is a paid add-on. Revisit this when it is generally available: the tokens cover most of what this CSS does, and the CSS would be dropped.
- **Load DM Sans and Newsreader with `@font-face`.** Microsoft's reference neither documents nor promises it. It would also need CORS headers on the web app, or would send every sign-in to Google Fonts.
- **A background image for the sage glows.** Microsoft scales and crops it differently on each screen and it costs a download. Two CSS radial gradients on `body` are sharp everywhere and free.
- **Custom UI (native authentication or a self-hosted sign-in page).** It would rebuild authentication to change how it looks.

## Consequences

- If Microsoft extends the custom CSS retirement to External ID, or renames its `ext-*` hooks, this file has to be rebuilt, most likely with Fluent design tokens.
- Branding and the tenant name are tenant-wide. A second app in the same tenant would share them unless branding themes are used.
- Microsoft limits the banner logo to 245 × 36 px with no 2× variant, so it is slightly soft on high-density screens.
