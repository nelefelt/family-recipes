# Recipe images are private and read through short-lived SAS links

Recipe images live in a private Blob Storage container. Everything else in the app needs sign-in, so images should too. The API's managed identity signs a user delegation SAS for each image when it builds a recipe response. No storage account key exists in config, and shared key access can stay disabled.

Each link grants read access to that one blob only, over HTTPS only. The link lifetime is aligned to fixed time windows, for example the whole hour, so every response in the same window returns the same URL and the browser cache keeps working. The link stays valid for a while after its window ends, so a page loaded just before the hour does not break at once. The app gets fresh links when it reloads recipe data. An image that fails to load triggers one reload. The API caches the user delegation key and renews it before it expires, instead of requesting one per link.

The API identity needs two Azure roles: write and delete on the image container, plus the right to request a user delegation key on the storage account. These are listed in `docs/deploy.md` when the account exists.

## Considered Options

- **Public container with unguessable blob names.** Simplest, and the URLs never change. Rejected because anyone holding a link could see the image without signing in, and the storage account would have to allow anonymous access. That would be the only public data in an app that otherwise requires sign-in.
- **API streams the image.** The web app sends its token as an `Authorization` header (MSAL), which an `<img>` element cannot send. Every image would have to be fetched in JavaScript and turned into an object URL. That means more web code, weaker caching, and all image traffic going through the API.
