import { MobileCreateRecipeButton } from "@/features/recipes/components/mobile-create-recipe-button";
import { RecipeBrowseControls } from "@/features/recipes/components/recipe-browse-controls";
import { RecipeList } from "@/features/recipes/components/recipe-list";

export default function Home() {
  return (
    <>
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 md:gap-8 md:px-6 md:py-12">
        <div className="flex flex-col gap-5">
          <h1 className="font-heading text-4xl leading-tight font-medium tracking-tight text-foreground md:text-5xl">
            Recept
          </h1>
          <RecipeBrowseControls />
        </div>

        <RecipeList />
      </main>
      <MobileCreateRecipeButton />
    </>
  );
}
