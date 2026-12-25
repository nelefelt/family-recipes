"use client";

import { Camera, CircleAlert, ImagePlus, Link2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { maxImportImages } from "@/features/recipes/api/import-recipe";
import { RecipeImportProgress } from "@/features/recipes/components/recipe-import-progress";
import { useImportRecipe } from "@/features/recipes/hooks/use-import-recipe";
import type { RecipeImportResponse } from "@/features/recipes/types/recipe";

interface RecipeImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (recipe: RecipeImportResponse) => void;
}

interface SelectedPhoto {
  file: File;
  previewUrl: string;
}

// Choose 1–4 photos of one recipe (its pages, in order) or paste a link, then wait while the API reads it.
// Closing while it reads cancels the import. The photos are only used to read the recipe: none becomes its image.
export const RecipeImportDialog = ({ open, onOpenChange, onImported }: RecipeImportDialogProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [photoLimitReached, setPhotoLimitReached] = useState(false);
  const importRecipe = useImportRecipe();

  // The previews are object URLs: release them when the dialog goes away.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl)), []);

  const clearPhotos = () => {
    photos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
    setPhotos([]);
    setPhotoLimitReached(false);
  };

  const addPhotos = (files: File[]) => {
    const room = maxImportImages - photos.length;
    const added = files.slice(0, room).map((file) => ({ file, previewUrl: URL.createObjectURL(file) }));
    setPhotos([...photos, ...added]);
    setPhotoLimitReached(files.length > room);
    importRecipe.reset();
  };

  const removePhoto = (index: number) => {
    URL.revokeObjectURL(photos[index].previewUrl);
    setPhotos(photos.filter((_, i) => i !== index));
    setPhotoLimitReached(false);
  };

  const handleImported = (recipe: RecipeImportResponse) => {
    setUrl("");
    clearPhotos();
    onImported(recipe);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      // Closing stops a running import, forgets the photos and an old error, so the dialog opens fresh next time.
      importRecipe.cancel();
      clearPhotos();
    }
    onOpenChange(nextOpen);
  };

  const hasPhotos = photos.length > 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        {importRecipe.isPending ? (
          <RecipeImportProgress
            source={photos.length > 1 ? "photos" : hasPhotos ? "photo" : "link"}
            onCancel={importRecipe.cancel}
          />
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <DialogTitle>Fyll i från bild eller länk</DialogTitle>
              <DialogDescription>
                {hasPhotos
                  ? "Är receptet på flera sidor? Lägg till dem i ordning, högst fyra."
                  : "Receptet fylls i åt dig. Granska det innan du sparar."}
              </DialogDescription>
            </div>

            {importRecipe.error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-destructive/15 bg-destructive/5 px-4 py-3 text-sm text-destructive"
              >
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <p>{importRecipe.error.message}</p>
              </div>
            ) : null}

            {/* accept="image/*" without capture, so phones offer both the camera and the photo library. */}
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              tabIndex={-1}
              aria-hidden="true"
              data-testid="recipe-import-photo-input"
              className="sr-only"
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                // Cleared, so picking the same file again still triggers a change.
                event.target.value = "";
                if (files.length > 0) {
                  addPhotos(files);
                }
              }}
            />

            {hasPhotos ? (
              <>
                <ol aria-label="Valda bilder" className="grid grid-cols-4 gap-2">
                  {photos.map((photo, index) => (
                    <li key={photo.previewUrl} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, not an optimisable asset */}
                      <img
                        src={photo.previewUrl}
                        alt={`Sida ${index + 1}`}
                        className="aspect-[3/4] w-full rounded-xl object-cover ring-1 ring-border/50"
                      />
                      <span className="absolute bottom-1 left-1 rounded-full bg-background/90 px-1.5 text-[11px] font-medium text-foreground">
                        {index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePhoto(index)}
                        aria-label={`Ta bort sida ${index + 1}`}
                        className="absolute -top-1.5 -right-1.5 flex size-7 items-center justify-center rounded-full bg-foreground text-background shadow-sm"
                      >
                        <X aria-hidden="true" className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ol>

                {photoLimitReached ? (
                  <p className="text-sm text-muted-foreground">Högst fyra bilder. De första fyra är valda.</p>
                ) : null}

                {photos.length < maxImportImages ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => inputRef.current?.click()}
                    className="h-12 w-full rounded-full text-base"
                  >
                    <ImagePlus aria-hidden="true" />
                    Lägg till bild
                  </Button>
                ) : null}

                <Button
                  type="button"
                  onClick={() =>
                    importRecipe.start(
                      {
                        kind: "images",
                        files: photos.map((photo) => photo.file),
                      },
                      handleImported,
                    )
                  }
                  className="h-12 w-full rounded-full text-base"
                >
                  Läs receptet
                </Button>
              </>
            ) : (
              <Button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="h-12 w-full rounded-full text-base"
              >
                <Camera aria-hidden="true" />
                Ta eller välj foto
              </Button>
            )}

            {hasPhotos ? null : (
              <>
                <div className="flex items-center gap-3 text-xs font-medium text-muted-foreground" aria-hidden="true">
                  <span className="h-px flex-1 bg-border" />
                  eller
                  <span className="h-px flex-1 bg-border" />
                </div>

                <form
                  className="flex flex-col gap-2"
                  onSubmit={(event) => {
                    // Its own form, inside a portal: submitting it must never submit the recipe form.
                    event.preventDefault();
                    event.stopPropagation();
                    if (url.trim() !== "") {
                      importRecipe.start({ kind: "link", url: url.trim() }, handleImported);
                    }
                  }}
                >
                  <Label htmlFor="recipe-import-url" className="text-[13px] font-medium text-foreground">
                    Länk till receptet
                  </Label>
                  <Input
                    id="recipe-import-url"
                    type="url"
                    inputMode="url"
                    autoComplete="off"
                    placeholder="https://"
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                    className="h-12 rounded-xl border-0 bg-background/70 px-4 shadow-none placeholder:text-muted-foreground/50 focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-primary/20"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={url.trim() === ""}
                    className="h-12 w-full rounded-full text-base"
                  >
                    <Link2 aria-hidden="true" />
                    Hämta recept
                  </Button>
                </form>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
