# Sign-in page branding (Entra External ID)

This runbook covers **how the Microsoft-hosted sign-in pages are branded**: the email view and the one-time code view on `familyrecipesnelefelt.ciamlogin.com`. The files live in [`branding/entra/`](../branding/entra/). The tenant is portal-managed ([deploy.md](deploy.md)), so applying them is a manual step: the portal is the main route, and Microsoft Graph is the documented alternative. Why classic Company branding with custom CSS: [ADR 0010](adr/0010-sign-in-pages-use-classic-company-branding-with-custom-css.md).

Branding changes only how the pages look. The user flow `FamilyRecipesSignUpSignIn`, self-service sign-up, email one-time code, the app registrations, tokens and the API's family allowlist (`Access__AllowedEmails`) stay as they are.

## What is versioned

| File | Goes to | Notes |
|---|---|---|
| `branding/entra/custom.css` | Company branding › Layout › Custom CSS | At most 25 KB. Only `ext-*` hooks, system fonts, no `url()`. The rules are at the top of the file. |
| `branding/entra/banner-logo.png` | Company branding › Sign-in form › Banner logo | 162 × 36 px, transparent. Microsoft's limit is 245 × 36 px. |
| `branding/entra/favicon.ico` | Company branding › Basics › Favicon | 16, 32 and 48 px. The same icon is the web app's `app/favicon.ico`, with `app/icon.svg` beside it. |
| `branding/entra/sv-SE.json` | User flows › `FamilyRecipesSignUpSignIn` › Languages › Swedish | Only the strings we write ourselves. Microsoft's Swedish covers the rest: buttons, errors, "Skicka ny kod". |
| `branding/entra/source/` | Nothing | SVG sources, the Newsreader font for the wordmark (SIL OFL) and a 2× PNG for checking sharpness. |
| `branding/entra/render-assets.mjs` | Nothing | Exports the PNG and ICO from the SVGs with Playwright's Chromium. Run `node branding/entra/render-assets.mjs` after `npm ci` in `family-recipes-web`. |
| `branding/entra/preview.html`, `serve-preview.mjs` | Nothing | Local preview, below. |

The web app asks for Swedish itself: `loginRequest` in `family-recipes-web/features/auth/lib/auth-config.ts` sends `ui_locales=sv-SE`. That is a display hint only, and it ships with a normal deploy.

## Preview locally

```powershell
node branding/entra/serve-preview.mjs
```

Open <http://localhost:4319/preview.html>. The page shows the email view, the code view, both error states and the disabled button at 390 px wide, and two of them at desktop width. Tick **Visa utan custom.css** to compare with Microsoft's default look. The markup copies Microsoft's structure and `ext-*` hooks, but its base styles are an approximation, so the real page still has to be checked after every upload.

## Apply in the portal

Who: an account with **Organizational Branding Administrator** (or higher) in the External ID tenant. Where: [Microsoft Entra admin center](https://entra.microsoft.com). Use the settings icon › **Directories + subscriptions** to switch to the External ID tenant, not Standardkatalog.

Before changing anything, take screenshots of the current sign-in page (email view) and of each Company branding tab, so you can see what to go back to.

1. **Tenant name.** Search **Tenant properties** › **Name**: `Nelefelts recept` › Save. Tenant ID, domain and app registrations do not change. The name appears in the one-time code email, as the fallback text for the banner, and as `{0}` in Microsoft's default strings.
2. **Company branding.** Go to **Entra ID › Custom branding** (or search *Company branding*) › **Default sign-in** › **Edit**.
   - **Basics:** Favicon `favicon.ico`. No background image. Page background colour `#f8f8f5`.
   - **Layout:** Template **Full-screen background**. Header **off**. Footer **on**, because it holds Microsoft's troubleshooting "…" button. Custom CSS `custom.css`.
   - **Header:** no logo.
   - **Footer:** leave **Privacy & Cookies** and **Terms of Use** unticked. The app has no such pages.
   - **Sign-in form:** Banner logo `banner-logo.png`. No square logos. Leave username hint text and sign-in page text empty. Self-service password reset does not apply, since sign-in uses an email code.
   - **Text:** nothing here. The strings come from the user flow in step 3, and both places write the same file, so the last save wins.
   - **Review + save.**
3. **Swedish strings.** Go to **Entra ID › External Identities › User flows** › `FamilyRecipesSignUpSignIn` › **Languages** › **Swedish** › **Sign up and sign in** › **Download defaults**. In the downloaded file, set the three keys from `branding/entra/sv-SE.json` (`SignIn_Title`, `SignIn_Description`, `SisuOtc_Title`) and leave everything else as Microsoft wrote it. Upload it as the override. It shows under **Configured**.
4. **Web app.** The `ui_locales` change and the new favicon ship when the branch is merged and `deploy` runs. Nothing to do in App Service.

Changes can take a few minutes to show. Test in a private window.

## Verify

Open the app's `/login` in a private window and select **Logga in**. Do this on a phone and on a desktop.

- [ ] The email view is in Swedish and shows the banner logo, "Logga in" in serif and our description. The card has rounded corners, the field is framed and the green **Nästa** button is full width.
- [ ] **Nästa** with an empty field: "Ange en giltig e-postadress." in red, and the field has a red edge.
- [ ] With a family address, the code email arrives in Swedish from "Nelefelts recept", and the code view shows "Ange koden".
- [ ] A wrong code shows Microsoft's error in red. "Skicka ny kod" is underlined and works.
- [ ] With the on-screen keyboard open on the phone, the field and the button are still reachable.
- [ ] Tab goes through the field, the link and the button in that order, with a visible focus ring on each.
- [ ] The "…" in the footer opens the troubleshooting details.
- [ ] Signed in, the app works as before. An address that is not on the allowlist still gets the app's "no access" page (403 from the API).
- [ ] The browser tab shows the green ChefHat icon both on the sign-in page and in the app.

## Roll back

- **Custom CSS only:** Company branding › Default sign-in › Edit › Layout › remove the custom CSS (or upload the previous file from Git history) › Save.
- **All branding:** set each tab back to match the screenshots from before the change. With Graph, `DELETE` the stream properties or set the strings to empty, as below.
- **Strings:** User flow › Languages › Swedish › **Remove overrides**.
- **Tenant name:** Tenant properties › Name › `Family Recipes`.
- **Web app:** revert the commit. `rollback.yml` restores the previous web package.

If the custom branding fails to load, Microsoft falls back to the neutral default. Sign-in keeps working either way.

## Microsoft Graph alternative

Graph does the same thing without the portal. It is documented here, not automated. Sign in to [Graph Explorer](https://developer.microsoft.com/graph/graph-explorer) as a branding administrator of the External ID tenant and consent to `OrganizationalBranding.ReadWrite.All`. Get the tenant ID from `GET https://graph.microsoft.com/v1.0/organization`.

Text values go in one `PATCH`, with `Accept-Language: 0` for the default branding:

```http
PATCH https://graph.microsoft.com/v1.0/organization/{tenant-id}/branding
Content-Type: application/json
Accept-Language: 0

{
  "backgroundColor": "#f8f8f5",
  "loginPageLayoutConfiguration": { "layoutTemplateType": "default", "isHeaderShown": false, "isFooterShown": true }
}
```

Files go in one `PUT` each, under the default localization `0`:

```http
PUT https://graph.microsoft.com/v1.0/organization/{tenant-id}/branding/localizations/0/customCSS
Content-Type: text/css
<contents of branding/entra/custom.css>

PUT .../branding/localizations/0/bannerLogo     Content-Type: image/png     <banner-logo.png>
PUT .../branding/localizations/0/favicon        Content-Type: image/x-icon  <favicon.ico>
```

Read everything back with `GET .../branding/localizations` to check or export it. The user-flow language override and the tenant name are portal steps in this runbook.

Sources (read 2026-12-27): [Customize hosted page branding](https://learn.microsoft.com/entra/external-id/customers/how-to-customize-branding-customers), [CSS reference](https://learn.microsoft.com/entra/fundamentals/reference-company-branding-css-template), [Customize the browser language](https://learn.microsoft.com/entra/external-id/customers/how-to-customize-languages-customers), [Update organizationalBranding](https://learn.microsoft.com/graph/api/organizationalbranding-update).
