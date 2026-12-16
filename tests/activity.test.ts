import { it, expect } from "vitest";
import { bounds, describe, filterLocal, groupDays, emptyFilters } from "../src/features/activity/model";
it("uses local calendar days including midnight without leaking adjacent dates", () => {
  const [start, end] = bounds("2026-03-29");
  const events = [start, end].map((created_at, i) => ({ created_at, id: String(i), action: i ? "DELETE" : "UPLOAD" }));
  expect(filterLocal(events, emptyFilters)).toEqual(events);
  expect(filterLocal(events, { day: "2026-03-29", action: "" })).toEqual([events[0]]);
  expect(filterLocal(events, { day: "", action: "DELETE" })).toEqual([events[1]]);
  const days = groupDays([events[1]!, events[0]!, events[0]!], new Date(end));
  expect(days[0]![0]).toMatch(/^Hoy/);
  expect(days[1]![0]).toMatch(/^Ayer/);
  expect(days[1]![1]).toHaveLength(2);
  expect(groupDays(events, new Date("2026-05-01"))[0]![0]).not.toContain("Hoy");
  expect(describe("DOWNLOAD_AUTHORIZED").label).toBe("Descarga autorizada");
  expect(describe("unrecognized").key).toBe("OTHER");
});
