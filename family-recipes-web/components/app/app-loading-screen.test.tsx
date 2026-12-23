import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppLoadingScreen, SLOW_START_DELAY_MS } from "@/components/app/app-loading-screen";

describe("AppLoadingScreen", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("explains the wait only once loading is slow", () => {
    render(<AppLoadingScreen />);

    expect(screen.getByRole("status")).toHaveTextContent("Laddar...");
    expect(screen.queryByText(/Appen startar/)).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(SLOW_START_DELAY_MS));

    expect(screen.getByRole("status")).toHaveTextContent("Appen startar. Det kan ta upp till en minut.");
  });
});
