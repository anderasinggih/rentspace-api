export interface ChatGroupLabelOption {
  id: number;
  name: string;
  slug: string;
}

export type ChatGroupAssignMode = "replace" | "add" | "remove";

function normalizeGroupKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function matchChatGroupLabels(
  availableLabels: ChatGroupLabelOption[],
  requestedKeys: string[]
): {
  matched: ChatGroupLabelOption[];
  unmatched: string[];
} {
  const bySlug = new Map<string, ChatGroupLabelOption>();
  const byName = new Map<string, ChatGroupLabelOption>();

  for (const label of availableLabels) {
    bySlug.set(normalizeGroupKey(label.slug), label);
    byName.set(normalizeGroupKey(label.name), label);
  }

  const matched: ChatGroupLabelOption[] = [];
  const seenIds = new Set<number>();
  const unmatched: string[] = [];

  for (const rawKey of requestedKeys) {
    const trimmed = rawKey.trim();
    if (!trimmed) {
      continue;
    }
    const normalized = normalizeGroupKey(trimmed);
    const found = bySlug.get(normalized) ?? byName.get(normalized);
    if (!found) {
      unmatched.push(trimmed);
      continue;
    }
    if (!seenIds.has(found.id)) {
      seenIds.add(found.id);
      matched.push(found);
    }
  }

  return { matched, unmatched };
}

export function mergeChatGroupLabelIds(
  currentIds: number[],
  targetIds: number[],
  mode: ChatGroupAssignMode
): number[] {
  const cleanCurrent = Array.from(new Set(currentIds));
  const cleanTarget = Array.from(new Set(targetIds));

  if (mode === "add") {
    return Array.from(new Set([...cleanCurrent, ...cleanTarget]));
  }

  if (mode === "remove") {
    const removeSet = new Set(cleanTarget);
    return cleanCurrent.filter((id) => !removeSet.has(id));
  }

  return cleanTarget;
}
