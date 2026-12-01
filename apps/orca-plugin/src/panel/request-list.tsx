// The saved requests as Orca's Tree, or as a flat List where this Orca cannot draw a Tree. Orca
// 1.4.248 draws "Tree is not available in this version of Orca" in its place, although the plugin
// typings date Tree to 1.4.247, so the panel asks `ui.has` instead of trusting `minimumOrca`.
import { Box, List, ListItem, read, set, Tree, ui } from "orca";
import type { RequestTreeItem, WorkspaceSnapshot } from "../protocol";
import { selectedKey } from "./state";

const LABEL = "Saved requests";

export interface ListedRequest {
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly icon: RequestTreeItem["icon"];
}

/** Every request in the tree, in order, described by its method and the folders around it. */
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

/** For Orca versions without Tree: one row per request, the chosen one marked. */
export function requestList(snapshot: WorkspaceSnapshot) {
  const chosen = read(selectedKey);
  const rows = listedRequests(snapshot.tree, (key) => key in snapshot.requests);
  return (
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
  return ui.has("Tree") ? requestTree(snapshot, expanded) : requestList(snapshot);
}
