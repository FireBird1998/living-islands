import { validateLumi } from "./validate-lumi.mjs";

console.log(JSON.stringify(await validateLumi(), null, 2));
