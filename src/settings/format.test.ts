import { describe, expect, it } from "vitest"
import { groupsText } from "./format"

describe("groupsText", () => {
  // Fails if the list wording or the singular/plural noun changes.
  it("words one, two and three groups", () => {
    expect(groupsText(0b1)).toBe("group 1")
    expect(groupsText(0b101)).toBe("groups 1 and 3")
    expect(groupsText(0b111)).toBe("groups 1, 2 and 3")
  })
})
