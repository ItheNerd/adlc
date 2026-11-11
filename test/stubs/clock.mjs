// Fake clock preload (`node --import clock.mjs`, set through NODE_OPTIONS by helpers/net.ts):
// shifts Date so the process starts at ADLC_TEST_NOW and keeps ticking from there. It reaches
// every node child too (the CLI, the stubs, node-based checks), so they agree on the time.
const at = process.env.ADLC_TEST_NOW;
if (at) {
  const Real = Date;
  const offset = Real.parse(at) - Real.now();
  if (Number.isNaN(offset)) throw new Error(`ADLC_TEST_NOW is not a date: ${at}`);
  globalThis.Date = class extends Real {
    constructor(...values) {
      if (values.length) super(...values);
      else super(Real.now() + offset);
    }
    static now() {
      return Real.now() + offset;
    }
  };
}
