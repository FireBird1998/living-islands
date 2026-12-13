import assert from "node:assert/strict";
import { readReference, validateReference } from "./reference.mjs";

const { entries, bytes } = await readReference("reference");
console.log("PASS", await validateReference(entries, bytes));

async function expectFailure(label, input, reason) {
  await assert.rejects(
    validateReference(input.entries, input.bytes),
    (error) => {
      assert.match(error.message, reason);
      console.log("Rejected", label, error.message);
      return true;
    },
  );
}
await expectFailure(
  "wrong scale",
  await readReference("wrong-scale"),
  /Wrong scale/,
);
await expectFailure(
  "absent socket",
  await readReference("missing-socket"),
  /SocketTop/,
);
await expectFailure(
  "missing credit",
  { entries: [{ ...entries[0], credit: "  " }], bytes },
  /Missing credit/,
);
await expectFailure(
  "duplicate ID",
  { entries: [...entries, ...entries], bytes },
  /Duplicate asset ID/,
);
await expectFailure(
  "outdated export",
  { entries, bytes: bytes.subarray(1) },
  /digest/,
);
await expectFailure(
  "missing source",
  { entries: [{ ...entries[0], sourceRevision: "" }], bytes },
  /Source revision/,
);

await expectFailure(
  "wrong width",
  await readReference("wrong-width"),
  /got 0\.4 x 1 x 0\.2 m/,
);
await expectFailure(
  "reversed post",
  await readReference("reversed"),
  /ScalePost: unexpected world orientation/,
);
await expectFailure(
  "twisted socket",
  await readReference("twisted-socket"),
  /SocketTop: unexpected world orientation/,
);
