import {
  createLibrary,
  defineComponent,
  Renderer,
} from "@openuidev/react-lang";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { z } from "zod/v4";
import { journalText as copy } from "../locales/en";
import type { ControlPanel, Profile } from "../play/profile";
import type { FixedSession } from "../simulation/fixed-session";
import { projectJournal } from "../simulation/journal";
import "./journal.css";

function Plate({ description }: { description: string }) {
  return (
    <svg viewBox="0 0 300 236" role="img" aria-label={description}>
      <title>{description}</title>
      <defs>
        <linearGradient id="amber" x2=".4" y2="1">
          <stop stopColor="#ffdc76" />
          <stop offset="1" stopColor="#da691d" />
        </linearGradient>
      </defs>
      <circle cx="150" cy="108" r="98" fill="#e2c97f" opacity=".23" />
      <circle
        cx="150"
        cy="108"
        r="105"
        stroke="#ac8543"
        strokeDasharray="1 5"
        strokeWidth="1.3"
        fill="none"
      />
      <path
        d="M175 239Q171 205 133 172M169 224Q187 193 213 204Q196 226 169 224M155 203Q125 185 101 201Q131 215 155 203"
        fill="#788355"
        stroke="#46604d"
        strokeWidth="2"
      />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cx="132"
          cy="158"
          rx="11"
          ry="18"
          transform={`rotate(${a} 132 173)`}
          fill="#9674af"
          stroke="#644f79"
          strokeWidth="1.4"
        />
      ))}
      <circle cx="132" cy="173" r="8" fill="#ffbf48" />
      <g transform="rotate(-12 150 110)">
        {[-1, 1].map((s) => (
          <g key={s} transform={`translate(150 108) scale(${s} 1)`}>
            <path
              d="M3 0Q69 -28 85 17Q97 44 71 48Q56 78 36 59L27 71L27 54Q5 44 3 0"
              fill="#234d4d"
            />
            <path
              d="M5 4Q63 -16 76 23Q51 63 30 44Q11 34 5 4"
              fill="url(#amber)"
            />
            <path
              d="M1 1C22 -51 82 -89 123 -72Q129 -41 104 -16Q96 5 70 11Q51 25 1 9"
              fill="#183e43"
            />
            <path
              d="M5 1Q35 -48 91 -63L80 -43L94 -38L76 -18Q51 10 5 6"
              fill="url(#amber)"
            />
            <path
              d="M5 4L80 -43M45 -21L66 -53M5 5L75 -17M5 8L66 36M5 7L35 46M5 7L75 19"
              fill="none"
              stroke="#633f2e"
              opacity=".66"
              strokeWidth="1.4"
            />
            {[
              [110, -62, 4],
              [102, -48, 5],
              [93, -31, 3],
              [76, -7, 3],
              [58, 5, 2],
              [69, 38, 3],
              [53, 54, 3],
            ].map(([x, y, r]) => (
              <circle key={x} cx={x} cy={y} r={r} fill="#ffedb7" />
            ))}
            <path
              d="M1 -13Q4 -32 15 -39"
              fill="none"
              stroke="#373229"
              strokeWidth="2"
            />
            <circle cx="15" cy="-39" r="2.6" fill="#373229" />
          </g>
        ))}
        <ellipse cx="150" cy="117" rx="5" ry="26" fill="#423733" />
        <circle cx="150" cy="91" r="6" fill="#263b34" />
      </g>
    </svg>
  );
}

const Entry = defineComponent({
  name: "FieldJournal",
  description: "One authored wildlife page for the current island walk",
  props: z.object({
    state: z.enum(["empty", "new", "known", "missing"]),
    name: z.string(),
    note: z.string(),
    illustration: z.string(),
  }),
  component: ({ props: p }) => (
    <article data-state={p.state}>
      <div className="leaf">
        <small>{p.state === "new" ? copy.fresh : copy.category}</small>
        <h2>{p.name}</h2>
        <p>{p.note}</p>
      </div>
      {p.state !== "empty" && (
        <figure>
          {p.state === "missing" ? (
            <p>
              <strong>{copy.missing}</strong>
              <br />
              {p.illustration}
            </p>
          ) : (
            <Plate description={p.illustration} />
          )}
          <figcaption>{copy.plate}</figcaption>
        </figure>
      )}
    </article>
  ),
});
const library = createLibrary({ components: [Entry], root: "FieldJournal" });

function program(session: FixedSession, fresh: boolean, missing: boolean) {
  const entry = projectJournal(session.discovery, navigator.language)[0];
  const values = entry
    ? [
        missing ? "missing" : fresh ? "new" : "known",
        entry.title,
        entry.description,
        entry.illustration,
      ]
    : ["empty", copy.empty, copy.hint, ""];
  return (
    "root = FieldJournal(" +
    values.map((v) => JSON.stringify(v)).join(", ") +
    ")"
  );
}
function binding(key: string) {
  return key.replace(/^Key/, "");
}
export function fieldJournal(
  profile: Profile,
): NonNullable<ControlPanel["journal"]> {
  const bar = document.createElement("aside");
  bar.className = "field-hud";
  const cue = document.createElement("span");
  cue.setAttribute("role", "status");
  const observe = document.createElement("button"),
    open = document.createElement("button");
  observe.type = open.type = "button";
  bar.append(cue, observe, open);
  const book = document.createElement("dialog");
  book.className = "field-book";
  book.setAttribute("aria-labelledby", "journal-title");
  const heading = document.createElement("h1");
  heading.id = "journal-title";
  heading.textContent = copy.title;
  heading.tabIndex = -1;
  const body = document.createElement("div");
  const back = document.createElement("button");
  back.type = "button";
  back.textContent = copy.back;
  book.append(heading, body, back);
  book.addEventListener("cancel", (e) => {
    e.preventDefault();
    back.click();
  });
  document.body.append(bar, book);
  const missing = new URLSearchParams(location.search).has("missing-media");
  let root: Root | undefined,
    current: FixedSession,
    returnTo: HTMLElement | null = null,
    read = false,
    last = "";
  return {
    connect(start, record) {
      open.onclick = start;
      observe.onclick = record;
    },
    update(session) {
      current = session;
      if (book.open) return;
      const visible = session.sighting === "visible",
        known = !!session.discovery;
      const signature = [
        visible,
        known,
        read,
        profile.keys.observe,
        profile.keys.journal,
        profile.buttons.observe,
        profile.buttons.journal,
      ].join("-");
      if (signature === last) return;
      last = signature;
      const label = (id: string) =>
        binding(profile.keys[id]) +
        " / " +
        (profile.buttons[id] === 2
          ? "X"
          : profile.buttons[id] === 8
            ? "View"
            : `Pad ${profile.buttons[id]}`);
      const restore = document.activeElement === observe;
      observe.hidden = !visible || known;
      observe.textContent = `${copy.observe} · ${label("observe")}`;
      open.textContent = `${copy.title} · ${label("journal")}`;
      cue.textContent = known && !read ? copy.discovered : "";
      if (observe.hidden && restore) open.focus();
    },
    get open() {
      return book.open;
    },
    show(resume) {
      returnTo =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      back.onclick = resume;
      root = createRoot(body);
      flushSync(() =>
        root?.render(
          <Renderer
            response={program(current, !read, missing)}
            library={library}
            isStreaming={false}
          />,
        ),
      );
      if (current.discovery) read = true;
      book.showModal();
      heading.focus();
      book.scrollTop = 0;
    },
    close() {
      book.close();
      root?.unmount();
      root = undefined;
      returnTo?.focus({ preventScroll: true });
      returnTo = null;
    },
    key(e) {
      if (!book.open) return false;
      if (
        e.code === "Escape" ||
        (e.code === profile.keys.journal &&
          !["Space", "Enter", "ArrowUp", "ArrowDown"].includes(e.code))
      ) {
        e.preventDefault();
        if (e.type === "keydown" && !e.repeat) back.click();
      }
      return true;
    },
    pad(pressed) {
      if (!book.open) return false;
      if (
        pressed.includes(1) ||
        (pressed.includes(profile.buttons.journal) &&
          ![12, 13].includes(profile.buttons.journal)) ||
        pressed.includes(0)
      )
        back.click();
      else if (pressed.includes(12) || pressed.includes(13))
        book.scrollBy(
          0,
          (pressed.includes(12) ? -1 : 1) * book.clientHeight * 0.6,
        );
      return true;
    },
    dispose() {
      root?.unmount();
      bar.remove();
      book.remove();
    },
  };
}
