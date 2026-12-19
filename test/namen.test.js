const test = require("node:test"),
  assert = require("node:assert/strict");
const { tabellen, tabelle, ansichten, pfad } = require("../namen");
const { schema, tabs } = require("../schema");
test("Plugin, Tabellen und Ansichten folgen der Saltcorn-Namenskonvention", () => {
  assert.equal(require("../package.json").name, "saltcorn-orderdesk");
  assert.deepEqual(Object.keys(tabellen).sort(), Object.keys(schema).sort());
  assert.deepEqual(Object.keys(ansichten).sort(), Object.keys(tabs).sort());
  const obj = [
    ...Object.keys(schema).map(tabelle),
    ...Object.values(ansichten),
  ];
  assert.equal(obj.length, new Set(obj).size);
  for (const x of obj) assert.match(x, /^orderdesk_[a-z]+(_[a-z]+)*$/);
  for (const [bereich, name] of Object.entries(ansichten))
    assert.equal(pfad(bereich + "?b=17&m=2"), "/view/" + name + "?b=17&m=2");
  assert.throws(() => pfad("unbekannt"));
  assert.throws(() => tabelle("unbekannt"));
});
