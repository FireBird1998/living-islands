import type { Profile } from "../play/profile.ts";
import type { CliffLayout } from "../simulation/cliff-layout.ts";
import type { CompanionPose } from "../simulation/companion.ts";
import { cueTimes, flight, type Passage } from "../simulation/encounter.ts";
import { tickRate } from "../simulation/fixed-session.ts";
import { bearing, type Point, surfaceAt } from "./spatial.ts";
import { makeMix } from "./synth.ts";

export type Footprint = Point & { side: "left" | "right" };
type Frame = {
  tick: number;
  ear: Point;
  yaw: number;
  speed: number;
  foot?: Footprint;
  companion?: CompanionPose;
  passage?: Passage;
};

export function trailSound(layout: CliffLayout, profile: Profile) {
  const caption = document.createElement("div");
  caption.className = "trail-caption";
  caption.setAttribute("role", "status");
  const hint = document.createElement("span");
  hint.className = "sound-hint";
  hint.setAttribute("role", "status");
  (document.querySelector("nav") ?? document.body).append(caption, hint);
  function explain() {
    const message =
      context?.state === "running" || profile.muted
        ? ""
        : context
          ? "Tap or press a key to enable sound."
          : "Audio unavailable.";
    if (hint.textContent !== message) hint.textContent = message;
  }
  const [x, , z] = layout.source.landmarks.Waterfall.position;
  const falls = { x, z };
  let mix: ReturnType<typeof makeMix> | undefined,
    context: AudioContext | undefined;
  const events = new AbortController();
  function activate() {
    if (!context) {
      try {
        context = new AudioContext();
        mix = makeMix(context);
        context.addEventListener("statechange", explain, {
          signal: events.signal,
        });
      } catch {
        void context?.close().catch(() => {});
        context = undefined;
        explain();
        return;
      }
    }
    if (context.state === "suspended") void context.resume().catch(() => {});
  }
  for (const event of ["keydown", "pointerdown"]) {
    window.addEventListener(event, activate, {
      signal: events.signal,
      capture: true,
    });
  }
  const counts = { grass: 0, wood: 0, call: 0, chirp: 0 };
  let current: { text: string; source: Point; until: number } | undefined;
  let near = false,
    curious = false;
  function show(text: string) {
    if (caption.textContent !== text) caption.textContent = text;
  }
  return {
    activatePad() {
      if (!context) {
        activate();
        explain();
      }
    },
    update({ tick, ear, yaw, speed, foot, companion, passage }: Frame) {
      if (context && context.state !== "running") explain();
      const water = bearing(ear, yaw, falls);
      mix?.update(profile, water.pan, water.distance, speed);
      if (
        passage &&
        counts.call &&
        passage.elapsed < cueTimes.call + 4 * tickRate
      )
        mix?.orientCall(
          bearing(ear, yaw, flight(layout.source, cueTimes.call)).pan,
        );
      const audible =
        !profile.muted && profile.effects > 0 && context?.state === "running";
      if (foot) {
        const surface = surfaceAt(layout, foot);
        counts[surface]++;
        if (audible) mix?.step(surface, foot.side);
      }
      if (!near && water.distance < 10) {
        near = true;
        current = {
          text: "Water rushes over the falls.",
          source: falls,
          until: tick + 3 * tickRate,
        };
      } else if (water.distance > 13) near = false;
      if (companion?.state === "curiosity" && !curious) {
        curious = true;
        counts.chirp++;
        if (audible) mix?.chirp(bearing(ear, yaw, companion).pan);
        current = {
          text: "Lumi chirps.",
          source: companion,
          until: tick + 2 * tickRate,
        };
      }
      if (passage && passage.elapsed >= cueTimes.call && counts.call === 0) {
        counts.call++;
        const source = flight(layout.source, cueTimes.call);
        if (audible) mix?.call(bearing(ear, yaw, source).pan);
        current = {
          text: "A deep call rises from below the cliff.",
          source,
          until: tick + 4 * tickRate,
        };
      }
      show(
        profile.captions && current && tick < current.until
          ? `${current.text} · ${bearing(ear, yaw, current.source).direction}`
          : "",
      );
    },
    pause() {
      mix?.silence();
      show("");
    },
    trace() {
      return {
        ...counts,
        level: mix?.level ?? 0,
        sources: mix?.count ?? 0,
        state: context?.state ?? "idle",
        caption: caption.textContent,
        ambient: profile.ambient,
        effects: profile.effects,
        muted: profile.muted,
      };
    },
    dispose() {
      events.abort();
      mix?.dispose();
      mix = undefined;
      caption.remove();
      hint.remove();
    },
  };
}
