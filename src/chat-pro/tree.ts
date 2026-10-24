/* Conversations as trees, like LibreChat and ChatGPT: editing a question or
   regenerating an answer adds a sibling instead of overwriting, and the page
   shows one branch at a time (‹ 2/3 ›). Messages live in one flat list with a
   parentId; the conversation remembers the tip of the branch on screen. */

export interface TreeNode {
  id: string;
  parentId?: string | null;
  role: "user" | "assistant";
}

export interface TreeConversation<M extends TreeNode> {
  messages: M[];
  leafId?: string;
  v?: number;
}

const ROOT = "";

/** Chats saved before branching existed are one straight line. */
export function migrateConversation<M extends TreeNode, C extends TreeConversation<M>>(conversation: C): C {
  if (conversation.v === 2) return conversation;
  let parent: string | null = null;
  const messages = conversation.messages.map((message) => {
    const linked = { ...message, parentId: parent };
    parent = message.id;
    return linked;
  });
  return { ...conversation, messages, leafId: messages[messages.length - 1]?.id, v: 2 };
}

export function childrenOf<M extends TreeNode>(messages: M[]): Map<string, M[]> {
  const map = new Map<string, M[]>();
  for (const message of messages) {
    const key = message.parentId ?? ROOT;
    const list = map.get(key);
    if (list) list.push(message);
    else map.set(key, [message]);
  }
  return map;
}

/** The branch that ends at leafId (root first). */
export function pathTo<M extends TreeNode>(messages: M[], leafId: string | null | undefined): M[] {
  if (!messages.length) return [];
  const byId = new Map(messages.map((message) => [message.id, message]));
  let current: M | undefined = (leafId ? byId.get(leafId) : undefined) ?? messages[messages.length - 1];
  const path: M[] = [];
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.push(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path.reverse();
}

/** From a message down to the newest answer under it. */
export function newestLeaf<M extends TreeNode>(children: Map<string, M[]>, id: string): string {
  let current = id;
  for (let guard = 0; guard < 10_000; guard++) {
    const kids = children.get(current);
    if (!kids?.length) return current;
    current = kids[kids.length - 1].id;
  }
  return current;
}

/** Versions of a message: the siblings with the same parent and role. */
export function versionsOf<M extends TreeNode>(children: Map<string, M[]>, message: M): M[] {
  return (children.get(message.parentId ?? ROOT) ?? []).filter((item) => item.role === message.role);
}

/** Removes a message and everything under it. */
export function withoutBranch<M extends TreeNode>(messages: M[], id: string): M[] {
  const children = childrenOf(messages);
  const drop = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const next = stack.pop()!;
    drop.add(next);
    for (const child of children.get(next) ?? []) stack.push(child.id);
  }
  return messages.filter((message) => !drop.has(message.id));
}
