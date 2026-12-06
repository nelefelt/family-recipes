# The recipe image is a separate resource, stored in Azure Blob Storage

A recipe has at most one image. The file lives in Azure Blob Storage; the database stores only a nullable blob name on `Recipe` (no file, no full URL, no SAS token), and the API turns it into an address when it answers. The image has its own endpoints to add, replace and remove it, separate from the JSON endpoints that create and update a recipe. Creating a recipe with an image is two calls: save the recipe, then upload the image.

We chose this over sending the image inside the recipe request (multipart) so that idempotency and the version check on recipe text keep working unchanged, and so that a failed upload never loses recipe text. The cost is that "new recipe with image" can end with a saved recipe and no image; the app must say so and offer a retry. A replaced image must survive a failed upload: the old image stays until the new one is stored.

The image endpoints follow the same rules as recipe updates: only the recipe's creator may change the image, the request must carry the recipe's current version (a stale version gets 409), and a successful call returns the whole updated recipe with its new version. This is forced by the data model, not only by taste: the blob name is a column on the recipe row, and SQL Server changes the row version on every update of that row, so an image change is a recipe change whether or not the API checks it. Checking it keeps one concurrency rule for the whole recipe.

The version travels in a `Recipe-Version` request header, because `DELETE` has no body. A stale version gets `409` and a missing or malformed header gets `400`, the same as a recipe update. The image service reuses the existing conflict exception, and the web app reuses its existing conflict message and reload action.

A separate image table was rejected because there is only one image per recipe; revisit it if recipes ever get several images.

## Considered Options

- **Image changes outside the version check.** Simpler calls, but the row version changes anyway, so text saves elsewhere still get 409, and the server could not detect an image change based on stale data. Only a separate image table would avoid the version bump, which is not worth it for a conflict that in practice needs the creator in two tabs.
- **`If-Match` with `412`/`428`.** This is the standard HTTP form, and the right one for an API with outside clients. Rejected here for three reasons. The only client is this repo's web app. It would split one kind of conflict into `409` for text and `412` for the image. And `If-Match` is meant to carry the version of the image resource itself, not of the recipe. Borrowing `If-Match` while keeping `409` was rejected outright, because it would contradict what the header means. If the API ever gets other clients, move both recipe text and image to `If-Match` together.
- **Multipart recipe request (image sent with the recipe).** One step for the user, but it replaces the JSON contract, complicates idempotency and the version check, and lets an image problem fail the whole save.
