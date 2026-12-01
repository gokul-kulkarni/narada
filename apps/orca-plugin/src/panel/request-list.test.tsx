import { assert, mockHost, mount, test } from "orca/testing";
import { KEYS, SNAPSHOT } from "../fixtures/snapshot";
import { listedRequests, requestList } from "./request-list";

const isRequest = (key: string) => key in SNAPSHOT.requests;

test("lists every request with its method and folders, leaving out what can't be sent", () => {
  assert.deepEqual(listedRequests(SNAPSHOT.tree, isRequest), [
    {
      key: KEYS.list,
      title: "List orders",
      description: "GET · Shop API / Orders",
      icon: "globe",
    },
    {
      key: KEYS.create,
      title: "Create order",
      description: "POST · Shop API / Orders",
      icon: "globe",
    },
  ]);
  assert.deepEqual(listedRequests([], isRequest), []);
});

test("the fallback list marks the chosen request and chooses the one pressed", async () => {
  const host = mockHost();
  // The list on its own, as an Orca without Tree draws it.
  const view = await mount(
    { default: () => requestList(SNAPSHOT) },
    { host, persisted: { plugin: { selectedKey: KEYS.list } } },
  );
  const rows = () => view.findAll({ type: "ListItem" });
  assert.deepEqual(
    rows().map((row) => [row.props.title, row.props.current]),
    [
      ["List orders", true],
      ["Create order", false],
    ],
  );

  const create = rows().find((row) => row.props.title === "Create order");
  assert.ok(create);
  await view.press(create);
  assert.equal(view.persisted.plugin?.selectedKey, KEYS.create);
  assert.deepEqual(
    rows().map((row) => row.props.current),
    [false, true],
  );
  assert.deepEqual(view.errors, []);
  assert.deepEqual(view.refusals, []);
  await view.unmount();
});
