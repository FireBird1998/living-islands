import { type Discovery, species } from "./observation.ts";

const english = Object.freeze({
  title: "Meadow butterfly",
  description:
    "It rests on the violet flowers until the wind drops. Look for a flash of gold when it opens its wings.",
  illustration:
    "A butterfly with golden wings and dark teal tips perches on a violet flower.",
});
const languages = new Map([["en", english]]);

// Only known facts become display data. The player's command contributes no
// prose, asset URLs or component source.
export function projectJournal(event: Discovery | undefined, locale = "en") {
  if (event === undefined) return Object.freeze([]);
  const tick = event.tick;
  if (
    event.kind !== "observation" ||
    event.species !== species ||
    !Number.isSafeInteger(tick) ||
    tick < 0 ||
    ![event.id, event.target, event.actor].every(
      (s) => typeof s === "string" && s.trim().length > 0,
    )
  )
    throw Error("Invalid wildlife discovery");
  const requested = locale.toLowerCase().split("-")[0];
  const language = languages.has(requested) ? requested : "en";
  const copy = languages.get(language) ?? english;
  return Object.freeze([
    Object.freeze({
      id: species,
      locale: language,
      observedAt: tick,
      ...copy,
    }),
  ]);
}
