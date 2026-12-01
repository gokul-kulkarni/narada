// The saved requests as Orca's Tree, or as a collection picker and a List of that collection's
// requests. Orca 1.4.248 draws "Tree is not available in this version of Orca" in place of a Tree
// while still answering `ui.has("Tree")` with true (as 1.4.284 does, which draws it), and both
// report `ui.catalog` 4. Nothing tells them apart, so a header button switches the view and the
// choice is kept per machine.
import {
  atom,
  Box,
  IconButton,
  List,
  ListItem,
  read,
  Select,
  set,
  Stack,
  Text,
  Tree,
  ui,
} from "orca";
import type { RequestTreeItem, WorkspaceSnapshot } from "../protocol";
import { selectedKey } from "./state";

const LABEL = "Saved requests";

/** The collection the list shows, kept across panel runs; its tree key, e.g. `c:col-1`. */
export const listedCollection = atom<string | null>("listedCollection", null, {
  persist: "plugin",
});

export type RequestView = "tree" | "collections";

/** The view picked with the header button; until then, the Tree wherever Orca claims to draw it. */
export const pickedView = atom<RequestView | null>("requestView", null, { persist: "plugin" });

export const requestView = (): RequestView =>
  read(pickedView) ?? (ui.has("Tree") ? "tree" : "collections");

export interface ListedRequest {
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly icon: RequestTreeItem["icon"];
}

/** Every request under `items`, in order, described by its method and the folders around it. */
export function listedRequests(
  items: readonly RequestTreeItem[],
  isRequest: (key: string) => boolean,
  path: readonly string[] = [],
): ListedRequest[] {
  return items.flatMap((item) => {
    if (item.children) return listedRequests(item.children, isRequest, [...path, item.label]);
    if (!isRequest(item.key)) return [];
    const where = path.join(" / ");
    return [
      {
        key: item.key,
        title: item.label,
        description: [item.description, where].filter(Boolean).join(" · "),
        icon: item.icon,
      },
    ];
  });
}

const holds = (item: RequestTreeItem, key: string): boolean =>
  item.key === key || (item.children ?? []).some((child) => holds(child, key));

/** The collection picked in the list, else the one holding the chosen request, else the first. */
export function shownCollection(
  tree: readonly RequestTreeItem[],
  picked: string | null,
  chosenRequest: string | null,
): RequestTreeItem | undefined {
  return (
    tree.find((collection) => collection.key === picked) ??
    (chosenRequest ? tree.find((collection) => holds(collection, chosenRequest)) : undefined) ??
    tree[0]
  );
}

/** For Orca versions without Tree: pick a collection, then one of its requests. */
export function requestList(snapshot: WorkspaceSnapshot) {
  const chosen = read(selectedKey);
  const collection = shownCollection(snapshot.tree, read(listedCollection), chosen);
  if (!collection) return null;
  const rows = listedRequests(collection.children ?? [], (key) => key in snapshot.requests);
  return (
    <Stack gap="xs">
      {snapshot.tree.length > 1 ? (
        <Select
          label="Collection"
          value={collection.key}
          options={snapshot.tree.map((c) => ({ value: c.key, label: c.label }))}
          onChange={(key) => set(listedCollection, key)}
        />
      ) : null}
      {rows.length === 0 ? (
        <Text muted size="sm">
          No requests in {collection.label}.
        </Text>
      ) : (
        <Box maxHeight={280} scroll="y">
          <List label={LABEL}>
            {rows.map((row) => (
              <ListItem
                key={row.key}
                title={row.title}
                description={row.description}
                icon={row.icon}
                current={row.key === chosen}
                onPress={() => set(selectedKey, row.key)}
              />
            ))}
          </List>
        </Box>
      )}
    </Stack>
  );
}

function requestTree(snapshot: WorkspaceSnapshot, expanded: readonly string[]) {
  return (
    <Tree
      label={LABEL}
      items={snapshot.tree}
      defaultExpanded={expanded}
      selected={read(selectedKey) ?? undefined}
      maxHeight="md"
      onSelect={({ key }) => {
        if (snapshot.requests[key]) set(selectedKey, key);
      }}
    />
  );
}

export function savedRequests(snapshot: WorkspaceSnapshot, expanded: readonly string[]) {
  return requestView() === "tree" ? requestTree(snapshot, expanded) : requestList(snapshot);
}

/** The header button that switches between the Tree and the collection picker. */
export function requestViewButton() {
  const tree = requestView() === "tree";
  return (
    <IconButton
      icon={tree ? "layers" : "branch"}
      label={tree ? "Browse by collection" : "Show as a tree"}
      tooltip={
        tree
          ? "Browse by collection (use this if the tree doesn't show)"
          : "Show saved requests as a tree"
      }
      variant="ghost"
      size="sm"
      onPress={() => set(pickedView, tree ? "collections" : "tree")}
    />
  );
}
