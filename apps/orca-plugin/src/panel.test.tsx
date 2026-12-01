import { assert, hostError, mockHost, mount, test, type TestPanel } from "orca/testing";
import { KEYS, RESPONSE, SNAPSHOT } from "./fixtures/snapshot";
import * as panel from "./panel";
import type { SendInput } from "./protocol";

const TREE = { label: "Saved requests" };
/** Everything the panel drew, text and props alike, for "is this shown" checks. */
const drawn = (view: TestPanel) => JSON.stringify(view.tree());

test("lists saved requests and sends the chosen one with edits", async () => {
  const sent: SendInput[] = [];
  const host = mockHost({
    requests: {
      "workspace.load": () => SNAPSHOT,
      "request.send": (input) => {
        sent.push(input as SendInput);
        return { ok: true as const, response: RESPONSE };
      },
    },
  });
  const view = await mount(panel, { host });
  assert.ok(view.find({ text: "Choose a request to send it." }));

  await view.selectItem(TREE, KEYS.list);
  assert.equal(view.valueOf({ label: "URL" }), "{{base}}/orders?limit=20");
  await view.select({ label: "Environment" }, "env-local");
  await view.type({ label: "URL" }, "&page=2");
  await view.press({ text: "Send" });

  assert.deepEqual(sent, [
    {
      collectionId: "col-1",
      requestId: "req-list",
      environmentId: "env-local",
      draft: {
        method: "GET",
        url: "{{base}}/orders?limit=20&page=2",
        headersText: "Accept: application/json",
        bodyText: "",
      },
    },
  ]);
  assert.ok(view.find({ text: "200 OK" }));
  assert.ok(view.find({ text: "142 ms · 182 B" }));
  assert.deepEqual(view.persisted.plugin, { selectedKey: KEYS.list, environmentId: "env-local" });

  await view.press({ text: "Undo edits" });
  assert.equal(view.valueOf({ label: "URL" }), "{{base}}/orders?limit=20");
  assert.deepEqual(view.errors, []);
  assert.deepEqual(view.refusals, []);
  await view.unmount();
});

test("edits query parameters as key/value rows and keeps them in step with the URL", async () => {
  const host = mockHost({ requests: { "workspace.load": () => SNAPSHOT } });
  const view = await mount(panel, { host, persisted: { plugin: { selectedKey: KEYS.list } } });
  const key = (n: number) => ({ label: `Parameter ${n} key` });
  const value = (n: number) => ({ label: `Parameter ${n} value` });
  const URL = { label: "URL" };
  assert.equal(view.valueOf(key(1)), "limit");
  assert.equal(view.valueOf(value(1)), "20");

  await view.type(value(1), "5", { replace: true });
  assert.equal(view.valueOf(URL), "{{base}}/orders?limit=5");

  // A new row stays on screen while blank, and joins the URL once it has a key.
  await view.press({ text: "Add parameter" });
  assert.equal(view.valueOf(key(2)), "");
  assert.equal(view.valueOf(URL), "{{base}}/orders?limit=5");
  await view.type(value(2), "red shoes");
  assert.equal(view.valueOf(URL), "{{base}}/orders?limit=5");
  await view.type(key(2), "q");
  assert.equal(view.valueOf(URL), "{{base}}/orders?limit=5&q=red%20shoes");

  // Editing the URL re-reads the rows from it.
  await view.type(URL, "&sort={{order}}");
  assert.equal(view.valueOf(key(3)), "sort");
  assert.equal(view.valueOf(value(3)), "{{order}}");

  await view.press({ label: "Remove parameter 1" });
  assert.equal(view.valueOf(URL), "{{base}}/orders?q=red%20shoes&sort={{order}}");
  assert.equal(view.valueOf(key(1)), "q");

  await view.press({ text: "Undo edits" });
  assert.equal(view.valueOf(key(1)), "limit");
  assert.equal(view.find(key(2)), null);
  assert.deepEqual(view.errors, []);
  assert.deepEqual(view.refusals, []);
  await view.unmount();
});

test("switches a parameter off and on with its toggle, keeping the row", async () => {
  const host = mockHost({ requests: { "workspace.load": () => SNAPSHOT } });
  const view = await mount(panel, { host, persisted: { plugin: { selectedKey: KEYS.list } } });
  const URL = { label: "URL" };

  await view.press({ text: "Add parameter" });
  await view.type({ label: "Parameter 2 key" }, "page");
  await view.type({ label: "Parameter 2 value" }, "2");
  assert.equal(view.valueOf(URL), "{{base}}/orders?limit=20&page=2");

  await view.press({ label: "Turn off parameter 1" });
  assert.ok(view.find({ label: "Turn on parameter 1" }));
  assert.equal(view.valueOf(URL), "{{base}}/orders?page=2");
  assert.equal(view.find({ label: "Parameter 1 key" })?.props.value, "limit");

  // A switched-off row is greyed out until it is turned back on.
  assert.equal(view.find({ label: "Parameter 1 value" })?.props.disabled, true);

  // A direct URL edit re-reads the rows but keeps the switched-off one, below them.
  await view.type(URL, "&sort=asc");
  assert.equal(view.find({ label: "Parameter 3 key" })?.props.value, "limit");
  assert.ok(view.find({ label: "Turn on parameter 3" }));

  await view.press({ label: "Turn on parameter 3" });
  assert.equal(view.valueOf(URL), "{{base}}/orders?page=2&sort=asc&limit=20");
  assert.equal(view.find({ label: "Parameter 3 value" })?.props.disabled, false);
  assert.deepEqual(view.errors, []);
  assert.deepEqual(view.refusals, []);
  await view.unmount();
});

test("switches between the tree and the collection picker, and remembers the choice", async () => {
  const host = mockHost({ requests: { "workspace.load": () => SNAPSHOT } });
  const view = await mount(panel, { host });
  assert.ok(view.find({ label: "Saved requests", type: "Tree" }));

  await view.press({ label: "Browse by collection" });
  assert.equal(view.find({ type: "Tree" }), null);
  const listed = view.findAll({ type: "ListItem" });
  assert.deepEqual(
    listed.map((row) => row.props.title),
    ["List orders", "Create order"],
  );
  await view.press(listed[0]!);
  assert.equal(view.valueOf({ label: "URL" }), "{{base}}/orders?limit=20");
  assert.equal(view.persisted.plugin?.requestView, "collections");
  await view.unmount();

  // The next panel run opens on the collection picker.
  const again = await mount(panel, { host, persisted: { plugin: { requestView: "collections" } } });
  assert.equal(again.find({ type: "Tree" }), null);
  await again.press({ label: "Show as a tree" });
  assert.ok(again.find({ type: "Tree" }));
  assert.deepEqual(again.errors, []);
  await again.unmount();
});

test("saves a request from a pasted cURL command and opens it", async () => {
  const created: unknown[] = [];
  const host = mockHost({
    requests: {
      "workspace.load": () => SNAPSHOT,
      "request.create": (input) => {
        created.push(input);
        if (created.length === 1) return { ok: false as const, error: "No URL found." };
        return { ok: true as const, key: KEYS.create };
      },
    },
  });
  const view = await mount(panel, { host });
  await view.press({ label: "New request from cURL" });
  assert.equal(view.valueOf({ label: "Collection" }), "col-1");

  await view.type({ label: "cURL command" }, "curl -X POST");
  await view.press({ text: "Save request" });
  assert.ok(drawn(view).includes("No URL found."));

  await view.type({ label: "cURL command" }, "curl https://api.example.com/orders", {
    replace: true,
  });
  await view.type({ label: "Name" }, "All orders");
  await view.select({ label: "Folder" }, "orders");
  await view.press({ text: "Save request" });

  assert.deepEqual(created.at(-1), {
    collectionId: "col-1",
    folderId: "orders",
    name: "All orders",
    curl: "curl https://api.example.com/orders",
  });
  assert.equal(view.find({ label: "cURL command" }), null);
  assert.deepEqual(view.persisted.plugin, { selectedKey: KEYS.create });
  assert.deepEqual(view.errors, []);
  await view.unmount();
});

test("shows a failed send and the scripts notice", async () => {
  const host = mockHost({
    requests: {
      "workspace.load": () => SNAPSHOT,
      "request.send": () => ({ ok: false, error: "fetch failed: connect ECONNREFUSED" }),
    },
  });
  const view = await mount(panel, { host, persisted: { plugin: { selectedKey: KEYS.create } } });
  // The folder holding the chosen request starts open, with the collections.
  assert.ok(drawn(view).includes('"defaultExpanded":["c:col-1","f:col-1:orders"]'));
  assert.ok(drawn(view).includes("scripts run only in the Narada app"));
  await view.press({ text: "Send" });
  assert.ok(drawn(view).includes("fetch failed: connect ECONNREFUSED"));
  await view.unmount();
});

test("asks for secret values the plugin does not have", async () => {
  const saved: unknown[] = [];
  const host = mockHost({
    requests: {
      "workspace.load": () => SNAPSHOT,
      "secret.set": (input) => (saved.push(input), { ok: true }),
    },
  });
  const view = await mount(panel, { host, persisted: { plugin: { environmentId: "env-prod" } } });
  await view.toggle({ text: /1 secret variable needs a value/ });
  await view.type({ label: "token" }, "s3cret", { submit: true });
  assert.deepEqual(saved, [{ environmentId: "env-prod", key: "token", value: "s3cret" }]);
  await view.unmount();
});

test("explains a missing folder and a worker failure", async () => {
  const missing = {
    ...SNAPSHOT,
    tree: [],
    requests: {},
    folder: { ...SNAPSHOT.folder, exists: false },
  };
  const empty = await mount(panel, {
    host: mockHost({ requests: { "workspace.load": () => missing } }),
  });
  assert.ok(drawn(empty).includes("No Narada collections found"));
  await empty.unmount();

  const failing = await mount(panel, {
    host: mockHost({
      requests: {
        "workspace.load": () => {
          throw hostError("unavailable", "The worker is not running");
        },
      },
    }),
  });
  assert.ok(drawn(failing).includes("Could not read the collections"));
  await failing.unmount();
});
