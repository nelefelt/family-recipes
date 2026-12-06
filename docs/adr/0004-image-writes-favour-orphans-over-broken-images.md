# Image writes favour orphaned blobs over broken images

Blob Storage and SQL cannot change in one transaction, so every image write orders its steps so that a failure leaves an unused blob rather than a recipe pointing at a missing one.

- **Add or replace:** process the image, upload it under a new name, then point the recipe at it with the version check, and only after that commit delete the old blob.
- **Remove image:** clear the recipe's blob name first, then delete the blob.
- **Delete recipe:** delete the row first, taking the blob name from the row that was actually deleted, then delete the blob.

Every upload gets a new name (`recipes/{recipeId}/{guid}`) that is never reused. A recipe can therefore only point at a name created by one of its own uploads, and once it stops pointing at a name it never will again.

No blob is deleted while the database might still reference it. The one ambiguous case is a save that throws after the commit may have succeeded, for example a timeout. Before deleting a blob from a failed save, the API re-reads the recipe and deletes only if it does not reference that name. If the re-read also fails, the blob is kept. When in doubt, keep the blob.

Deletes are best effort. A failure is logged with the blob name and does not fail the request, because the recipe is already correct. The storage account has blob soft delete for 7 days, so a wrongly deleted image can be restored.

There is no cleanup job. Orphans should be rare and cost almost nothing. A job that compares storage with the database could delete an image that has been uploaded but not yet linked to its recipe. If the logs show orphans becoming common, a cleanup job can be added later without changing anything above.

## Considered Options

- **Scheduled cleanup of unreferenced blobs.** It keeps storage tidy, but it adds a moving part with delete rights. It also needs a grace period to avoid racing uploads, and all to save fractions of a cent.
- **Delete the old blob before saving the new one.** Rejected because a failed upload or save would leave the recipe without its image.
