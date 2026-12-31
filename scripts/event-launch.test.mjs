import assert from "node:assert/strict";
import { test } from "node:test";
import { eventCountdownState, eventDateParts, formatEventDates, isEventDate, istTimestamp, officialEventDates } from "../src/lib/event-dates.ts";

test("formats two distinct event dates in IST", () => {
  assert.equal(formatEventDates(officialEventDates), "7th & 9th January 2027");
  assert.equal(eventDateParts(officialEventDates[0]).long, "Thursday, 7th January 2027");
  assert.equal(eventDateParts(officialEventDates[1]).long, "Saturday, 9th January 2027");
  assert.equal(formatEventDates(["2027-01-31", "2027-02-01"]), "31st January 2027 & 1st February 2027");
  assert.equal(isEventDate("2027-02-29"), false);
  assert.equal(isEventDate("2028-02-29"), true);
  assert.equal(istTimestamp(officialEventDates[0]), Date.parse("2027-01-06T18:30:00Z"));
  assert.equal(istTimestamp(officialEventDates[1]), Date.parse("2027-01-08T18:30:00Z"));
});

test("counts down and changes at midnight IST on both event dates", () => {
  const clock = (now) => eventCountdownState(officialEventDates, Date.parse(now));
  assert.deepEqual(clock("2027-01-06T18:29:59.999Z"), { phase: "upcoming", remainingSeconds: 1 });
  assert.deepEqual(clock("2027-01-06T18:30:00Z"), { phase: "first-day", remainingSeconds: 172800 });
  assert.deepEqual(clock("2027-01-07T18:30:00Z"), { phase: "between", remainingSeconds: 86400 });
  assert.deepEqual(clock("2027-01-08T18:29:59.999Z"), { phase: "between", remainingSeconds: 1 });
  assert.deepEqual(clock("2027-01-08T18:30:00Z"), { phase: "second-day", remainingSeconds: null });
  assert.deepEqual(clock("2027-01-09T18:29:59.999Z"), { phase: "second-day", remainingSeconds: null });
  assert.deepEqual(clock("2027-01-09T18:30:00Z"), { phase: "concluded", remainingSeconds: null });
});
