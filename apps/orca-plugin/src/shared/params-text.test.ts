import { assert, test } from "orca/testing";
import { readQuery, urlWithParams } from "./params-text";

test("reads a URL's query as decoded key/value pairs", () => {
  assert.deepEqual(readQuery("{{base}}/orders?limit=2&q=a%20b&flag&next={{cursor}}&x=y=z#top"), [
    { key: "limit", value: "2" },
    { key: "q", value: "a b" },
    { key: "flag", value: "" },
    { key: "next", value: "{{cursor}}" },
    { key: "x", value: "y=z" },
  ]);
  assert.deepEqual(readQuery("https://api.example.com/items"), []);
});

test("rewrites only the query, encoding values but keeping {{variables}}", () => {
  assert.equal(
    urlWithParams("{{base}}/orders?old=1#top", [
      { key: "limit", value: "5" },
      { key: "q", value: "a b&c" },
      { key: "id", value: "{{orderId}}" },
    ]),
    "{{base}}/orders?limit=5&q=a%20b%26c&id={{orderId}}#top",
  );
  assert.equal(urlWithParams("{{base}}/orders?old=1", []), "{{base}}/orders");
  assert.equal(urlWithParams("{{base}}/x", [{ key: "flag", value: "" }]), "{{base}}/x?flag");
});

test("leaves out pairs with a blank key", () => {
  assert.equal(
    urlWithParams("{{base}}/x", [
      { key: "", value: "orphan" },
      { key: "  ", value: "" },
      { key: " a ", value: "1" },
    ]),
    "{{base}}/x?a=1",
  );
});

test("round-trips what it reads", () => {
  const url = "https://h/p?a=1&b=two%20words&c={{v}}";
  assert.equal(urlWithParams(url, readQuery(url)), url);
});
