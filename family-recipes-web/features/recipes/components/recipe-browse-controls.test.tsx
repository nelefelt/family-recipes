import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RecipeBrowseControls } from "@/features/recipes/components/recipe-browse-controls";

const { toastInfo } = vi.hoisted(() => ({ toastInfo: vi.fn() }));

vi.mock("sonner", () => ({ toast: { info: toastInfo } }));

describe("RecipeBrowseControls before search and favourites are built", () => {
  beforeEach(() => {
    toastInfo.mockClear();
  });

  it("says search is coming instead of accepting text that would filter nothing", async () => {
    const user = userEvent.setup();
    render(<RecipeBrowseControls />);
    const search = screen.getByRole("searchbox", { name: "Sök recept" });

    expect(search).toHaveAttribute("readonly");
    await user.click(search);
    await user.keyboard("pasta");

    expect(search).toHaveValue("");
    expect(toastInfo).toHaveBeenCalledWith(
      "Sökningen kommer snart",
      expect.objectContaining({ id: "coming-soon-search" }),
    );
  });

  it("says favourites are coming and keeps Recept selected", async () => {
    const user = userEvent.setup();
    render(<RecipeBrowseControls />);

    await user.click(screen.getByRole("button", { name: "Favoriter" }));

    expect(toastInfo).toHaveBeenCalledWith(
      "Favoriter kommer snart",
      expect.objectContaining({ id: "coming-soon-favorites" }),
    );
    expect(screen.getByRole("button", { name: "Recept" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Favoriter" })).toHaveAttribute("aria-pressed", "false");
  });
});
