import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("keeps the theme's font sizes beside a text colour", () => {
    expect(cn("text-display text-white")).toBe("text-display text-white");
    expect(cn("text-body text-muted-foreground")).toBe(
      "text-body text-muted-foreground",
    );
  });

  it("still lets a later font size win", () => {
    expect(cn("text-body", "text-sm")).toBe("text-sm");
  });
});
