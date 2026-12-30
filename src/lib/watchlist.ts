import type { Instrument } from "./types"

export const TAGS = [
  { id: "red", label: "Red", color: "#f23645" },
  { id: "orange", label: "Orange", color: "#ff9800" },
  { id: "green", label: "Green", color: "#089981" },
  { id: "blue", label: "Blue", color: "#2962ff" },
  { id: "purple", label: "Purple", color: "#9c27b0" },
] as const

export type TagId = (typeof TAGS)[number]["id"]

export interface Section {
  id: string
  name: string
  collapsed: boolean
  pairs: string[]
}

export interface Watchlist {
  /** Pairs above the first section. */
  top: string[]
  sections: Section[]
  tags: Record<string, TagId>
  /** What one click on a pair's flag applies. */
  lastTag?: TagId
}

const GROUPS = [
  { type: "CURRENCY", name: "Forex" },
  { type: "METAL", name: "Metals" },
  { type: "CFD", name: "CFDs" },
]

/** The list a new user starts with: every pair, grouped by kind. */
export function seedWatchlist(instruments: Instrument[]): Watchlist {
  const sections = GROUPS.map(({ type, name }) => ({
    id: type.toLowerCase(),
    name,
    collapsed: false,
    pairs: instruments.filter((i) => i.type === type).map((i) => i.name),
  })).filter((s) => s.pairs.length)
  return { top: [], sections, tags: {} }
}

export const listedPairs = (list: Watchlist) => [...list.top, ...list.sections.flatMap((s) => s.pairs)]

export function removePair(list: Watchlist, name: string): Watchlist {
  const without = (pairs: string[]) => pairs.filter((p) => p !== name)
  return { ...list, top: without(list.top), sections: list.sections.map((s) => ({ ...s, pairs: without(s.pairs) })) }
}

/** New pairs go to the end of the list. */
export function addPair(list: Watchlist, name: string): Watchlist {
  if (listedPairs(list).includes(name)) return list
  const last = list.sections.at(-1)
  if (!last) return { ...list, top: [...list.top, name] }
  return { ...list, sections: [...list.sections.slice(0, -1), { ...last, collapsed: false, pairs: [...last.pairs, name] }] }
}

export function setTag(list: Watchlist, name: string, tag: TagId | null): Watchlist {
  const tags = { ...list.tags }
  if (tag) tags[name] = tag
  else delete tags[name]
  return { ...list, tags, lastTag: tag ?? list.lastTag }
}

export function addSection(list: Watchlist, id: string): Watchlist {
  return { ...list, sections: [...list.sections, { id, name: "New section", collapsed: false, pairs: [] }] }
}

export function updateSection(list: Watchlist, id: string, patch: Partial<Section>): Watchlist {
  return { ...list, sections: list.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) }
}

/** Its pairs stay in the list, joining whatever is above. */
export function removeSection(list: Watchlist, id: string): Watchlist {
  const index = list.sections.findIndex((s) => s.id === id)
  if (index < 0) return list
  const { pairs } = list.sections[index]
  const sections = list.sections.filter((s) => s.id !== id)
  if (index === 0) return { ...list, top: [...list.top, ...pairs], sections }
  const above = sections[index - 1]
  sections[index - 1] = { ...above, pairs: [...above.pairs, ...pairs] }
  return { ...list, sections }
}

/** Keys of the draggable rows: pairs by name, section headers with a prefix. */
export const sectionKey = (id: string) => `section:${id}`

export function rowsOf(list: Watchlist): string[] {
  return [...list.top, ...list.sections.flatMap((s) => [sectionKey(s.id), ...(s.collapsed ? [] : s.pairs)])]
}

/** Apply a drag of the row `active` onto the row `over`. */
export function moveRow(list: Watchlist, active: string, over: string): Watchlist {
  if (active === over) return list
  const rows = rowsOf(list)
  const from = rows.indexOf(active)
  const to = rows.indexOf(over)
  if (from < 0 || to < 0) return list

  if (active.startsWith("section:")) {
    // A section moves as a block, to the place of the section it was dropped in.
    let header = to
    while (header >= 0 && !rows[header].startsWith("section:")) header--
    const sections = [...list.sections]
    const source = sections.findIndex((s) => sectionKey(s.id) === active)
    const target = header < 0 ? 0 : sections.findIndex((s) => sectionKey(s.id) === rows[header])
    sections.splice(target, 0, ...sections.splice(source, 1))
    return { ...list, sections }
  }

  // Dropping onto a closed section puts the pair inside it.
  const closed = list.sections.find((s) => s.collapsed && sectionKey(s.id) === over)
  if (closed) {
    const next = removePair(list, active)
    return { ...next, sections: next.sections.map((s) => (s.id === closed.id ? { ...s, pairs: [...s.pairs, active] } : s)) }
  }

  rows.splice(to, 0, ...rows.splice(from, 1))
  const at = rows.indexOf(active)
  let header = at - 1
  while (header >= 0 && !rows[header].startsWith("section:")) header--
  const next = removePair(list, active)
  // Position among the pairs that share the header.
  const index = at - header - 1
  if (header < 0) {
    next.top.splice(index, 0, active)
    return next
  }
  const section = next.sections.find((s) => sectionKey(s.id) === rows[header])!
  const pairs = [...section.pairs]
  pairs.splice(section.collapsed ? pairs.length : index, 0, active)
  return { ...next, sections: next.sections.map((s) => (s === section ? { ...s, pairs } : s)) }
}

/** Read a saved list, dropping anything malformed. `null` means never edited. */
export function parseWatchlist(saved: unknown): Watchlist | null {
  const input = saved as Partial<Watchlist> | null | undefined
  if (!input || !Array.isArray(input.top) || !Array.isArray(input.sections)) return null
  const seen = new Set<string>()
  const pairs = (value: unknown) =>
    (Array.isArray(value) ? value : []).filter((p): p is string => {
      if (typeof p !== "string" || seen.has(p)) return false
      seen.add(p)
      return true
    })
  const tags: Record<string, TagId> = {}
  for (const [name, tag] of Object.entries(input.tags ?? {})) {
    if (TAGS.some((t) => t.id === tag)) tags[name] = tag
  }
  return {
    top: pairs(input.top),
    sections: input.sections
      .filter((s) => s && typeof s.id === "string" && typeof s.name === "string")
      .map((s) => ({ id: s.id, name: s.name, collapsed: s.collapsed === true, pairs: pairs(s.pairs) })),
    tags,
    ...(TAGS.some((t) => t.id === input.lastTag) ? { lastTag: input.lastTag } : {}),
  }
}

/** One click: tag with the last used color, or remove the tag it has. */
export const toggleTag = (list: Watchlist, name: string) =>
  setTag(list, name, list.tags[name] ? null : (list.lastTag ?? TAGS[0].id))

/**
 * The pair after `current` as the sidebar shows them: those with the filtered
 * tag, or else every pair outside closed sections. Wraps around.
 */
export function nextPair(list: Watchlist, available: string[], filter: TagId | null, current: string | undefined) {
  const has = (name: string) => available.includes(name)
  const tagged = filter ? listedPairs(list).filter((n) => has(n) && list.tags[n] === filter) : []
  const order = tagged.length ? tagged : rowsOf(list).filter(has)
  return order.length ? order[(order.indexOf(current ?? "") + 1) % order.length] : undefined
}
