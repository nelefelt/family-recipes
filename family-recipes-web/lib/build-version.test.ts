import { describe, expect, it } from "vitest";
import { BUILD_VERSION_HEADER, buildVersionHeaders } from "./build-version";

describe("buildVersionHeaders", () => {
  it("sends the build version on every route", () => {
    expect(buildVersionHeaders("75707d8298cfdcc87a6dfdca2d82544d8ac54995")).toEqual([
      {
        source: "/:path*",
        headers: [
          { key: BUILD_VERSION_HEADER, value: "75707d8298cfdcc87a6dfdca2d82544d8ac54995" },
        ],
      },
    ]);
  });

  it.each([undefined, "", "   "])("sends no header when the build version is %j", (value) => {
    expect(buildVersionHeaders(value)).toEqual([]);
  });
});
