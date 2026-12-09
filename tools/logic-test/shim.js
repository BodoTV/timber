// Test helpers: in-memory localStorage and stubs for the browser bits the scripts touch at load time.
var store = {};
var localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
var window = { addEventListener() {} };
var document = { createElement: () => ({ getContext: () => ({}) }) };
var fakeNow = Date.UTC(2026, 0, 5, 9, 0, 0);

