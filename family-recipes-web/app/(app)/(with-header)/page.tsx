import { Suspense } from "react";
import { MobileCreateRecipeButton } from "@/features/recipes/components/mobile-create-recipe-button";
import { RecipeBrowser } from "@/features/recipes/components/recipe-browser";

const heading = (
  <h1 className="font-heading text-4xl leading-tight font-medium tracking-tight text-foreground md:text-5xl">
    Recept
  </h1>
);

export default function Home() {
  return (
    <>
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 md:gap-8 md:px-6 md:py-12">
        {/* The search and filters come from the URL, which is only known in the browser. */}
        <Suspense fallback={heading}>
          <RecipeBrowser heading={heading} />
        </Suspense>
      </main>
      <MobileCreateRecipeButton />
    </>
  );
}
