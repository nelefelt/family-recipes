import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { apiBaseUrl } from "@/features/auth/lib/auth-config";
import { CurrentUserBootstrap } from "@/features/users/components/current-user-bootstrap";
import { renderWithProviders } from "@/test/render-with-providers";
import { server } from "@/test/server";

describe("CurrentUserBootstrap", () => {
  it("shows the app to a family member", async () => {
    server.use(http.put(`${apiBaseUrl}/api/users/me`, () => HttpResponse.json({ id: 1, name: "Anna" })));

    renderWithProviders(<CurrentUserBootstrap>Receptlistan</CurrentUserBootstrap>);

    expect(await screen.findByText("Receptlistan")).toBeInTheDocument();
  });

  it("tells a signed-in user who is not on the allowlist that they have no access", async () => {
    server.use(http.put(`${apiBaseUrl}/api/users/me`, () => new HttpResponse(null, { status: 403 })));

    renderWithProviders(<CurrentUserBootstrap>Receptlistan</CurrentUserBootstrap>);

    expect(await screen.findByRole("heading", { name: "Du har inte tillgång ännu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Logga ut" })).toBeInTheDocument();
    expect(screen.queryByText("Receptlistan")).not.toBeInTheDocument();
  });
});
