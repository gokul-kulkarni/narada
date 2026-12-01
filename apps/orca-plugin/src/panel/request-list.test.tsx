import { assert, mockHost, mount, test } from "orca/testing";
import { KEYS, SNAPSHOT } from "../fixtures/snapshot";
import type { WorkspaceSnapshot } from "../protocol";
import { listedRequests, requestList, shownCollection } from "./request-list";

const HEALTH = "r:col-2:req-health";

/** The fixture plus a second collection with one top-level request. */
const TWO_COLLECTIONS: WorkspaceSnapshot = {
  ...SNAPSHOT,
  tree: [
    ...SNAPSHOT.tree,
    {
      key: "c:col-2",
      label: "Status API",
      icon: "folder",
      children: [{ key: HEALTH, label: "Health", description: "GET", icon: "globe" }],
    },
  ],
  requests: {
    ...SNAPSHOT.requests,
    [HEALTH]: { ...SNAPSHOT.requests[KEYS.list]!, key: HEALTH, name: "Health" },
  },
};

const isRequest = (key: string) => key in SNAPSHOT.requests;

test("lists a collection's requests with their method and folders, leaving out what can't be sent", () => {
  assert.deepEqual(listedRequests(SNAPSHOT.tree[0]!.children!, isRequest), [
    { key: KEYS.list, title: "List orders", description: "GET · Orders", icon: "globe" },
    { key: KEYS.create, title: "Create order", description: "POST · Orders", icon: "globe" },
  ]);
  assert.deepEqual(listedRequests([], isRequest), []);
});

test("shows the picked collection, else the chosen request's, else the first", () => {
  const tree = TWO_COLLECTIONS.tree;
  assert.equal(shownCollection(tree, "c:col-2", KEYS.list)?.key, "c:col-2");
  assert.equal(shownCollection(tree, null, HEALTH)?.key, "c:col-2");
  assert.equal(shownCollection(tree, "c:gone", null)?.key, "c:col-1");
  assert.equal(shownCollection([], null, null), undefined);
});

test("picks a collection, then lists only its requests", async () => {
  const view = await mount(
    { default: () => requestList(TWO_COLLECTIONS) },
    { host: mockHost(), persisted: { plugin: { selectedKey: KEYS.list } } },
  );
  const rows = () =>
    view.findAll({ type: "ListItem" }).map((row) => [row.props.title, row.props.current]);
  const COLLECTION = { label: "Collection" };

  // Opens on the chosen request's collection, with that request marked.
  assert.equal(view.valueOf(COLLECTION), "c:col-1");
  assert.deepEqual(rows(), [
    ["List orders", true],
    ["Create order", false],
  ]);

  await view.select(COLLECTION, "c:col-2");
  assert.deepEqual(rows(), [["Health", false]]);
  assert.equal(view.persisted.plugin?.listedCollection, "c:col-2");

  const health = view.findAll({ type: "ListItem" })[0];
  assert.ok(health);
  await view.press(health);
  assert.equal(view.persisted.plugin?.selectedKey, HEALTH);
  assert.deepEqual(rows(), [["Health", true]]);
  assert.deepEqual(view.errors, []);
  assert.deepEqual(view.refusals, []);
  await view.unmount();
});

test("leaves out the collection picker when there is only one collection", async () => {
  const view = await mount({ default: () => requestList(SNAPSHOT) }, { host: mockHost() });
  assert.equal(view.find({ label: "Collection" }), null);
  assert.equal(view.findAll({ type: "ListItem" }).length, 2);
  await view.unmount();
});
