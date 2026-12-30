import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ChevronDown, ChevronRight, Flag, FolderPlus, Pencil, Plus, Search, Settings, X } from "lucide-react"
import { DropdownMenu } from "radix-ui"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sidebar, SidebarContent, SidebarGroup, SidebarHeader } from "@/components/ui/sidebar"
import type { Instrument } from "@/lib/types"
import { cn } from "@/lib/utils"
import {
  addPair,
  addSection,
  listedPairs,
  moveRow,
  removePair,
  removeSection,
  rowsOf,
  sectionKey,
  setTag,
  TAGS,
  toggleTag,
  updateSection,
  type Section,
  type TagId,
  type Watchlist,
} from "@/lib/watchlist"

/** A row that can be dragged to a new place. */
function Sortable({ id, disabled, children }: { id: string; disabled?: boolean; children: ReactNode }) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id, disabled })
  return (
    <li
      ref={setNodeRef}
      // Dragging is by pointer; the buttons inside keep their own roles and focus.
      {...listeners}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("list-none touch-none", isDragging && "relative z-10 opacity-70")}
    >
      {children}
    </li>
  )
}

function PairRow({ instrument, tag, lastTag, selected, onSelect, onTag, onToggleTag, onRemove }: {
  instrument: Instrument
  tag: TagId | undefined
  lastTag: TagId
  selected: boolean
  onSelect: () => void
  onTag: (tag: TagId) => void
  onToggleTag: () => void
  onRemove: () => void
}) {
  const [menu, setMenu] = useState(false)
  const color = TAGS.find((t) => t.id === tag)?.color
  const name = instrument.displayName
  const item = "hover:bg-accent focus:bg-accent grid size-7 cursor-pointer place-items-center rounded-md outline-none"
  const preview = TAGS.find((t) => t.id === lastTag)!.color
  return (
    <div
      data-pair={instrument.name}
      data-selected={selected}
      onContextMenu={(e) => {
        e.preventDefault()
        setMenu(true)
      }}
      className={cn("group/pair flex h-8 items-center gap-1 rounded-xl px-1", !selected && "hover:bg-sidebar-accent")}
    >
      {/* A click toggles the last used tag; a right click offers the colors. */}
      <DropdownMenu.Root open={menu} onOpenChange={setMenu}>
        <div className="relative shrink-0">
          <DropdownMenu.Trigger asChild>
            <span aria-hidden className="pointer-events-none absolute inset-0" />
          </DropdownMenu.Trigger>
          <button
            type="button"
            aria-label={`Tag ${name}`}
            aria-pressed={!!tag}
            title={tag ? "Remove tag (right-click for colors)" : "Tag (right-click for colors)"}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onToggleTag}
            className={cn("group/flag grid size-6 place-items-center rounded-md", !color && "opacity-0 group-hover/pair:opacity-60 focus-visible:opacity-100")}
          >
            <Flag
              className="size-3.5"
              style={color ? { color, fill: color } : { color: preview }}
            />
          </button>
        </div>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" aria-label={`Tag color for ${name}`} className="chart-panel backdrop-blur-md z-50 flex items-center gap-0.5 rounded-xl border p-1 shadow-lg">
            {TAGS.map((t) => (
              <DropdownMenu.Item key={t.id} aria-label={t.label} title={t.label} className={cn(item, tag === t.id && "bg-accent")} onSelect={() => onTag(t.id)}>
                <Flag className="size-4" style={{ color: t.color, fill: t.color }} />
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <button type="button" aria-current={selected} className="h-full min-w-0 flex-1 truncate text-left" onClick={onSelect}>
        {name}
      </button>
      <button
        type="button"
        aria-label={`Remove ${name}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onRemove}
        className="grid size-6 shrink-0 place-items-center rounded-md opacity-0 group-hover/pair:opacity-60 hover:!opacity-100 focus-visible:opacity-100"
      >
        <X className="size-3.5" />
      </button>
    </div>
  )
}

function SectionRow({ section, editing, onToggle, onEdit, onRename, onDelete }: {
  section: Section
  editing: boolean
  onToggle: () => void
  onEdit: () => void
  onRename: (name: string) => void
  onDelete: () => void
}) {
  const Chevron = section.collapsed ? ChevronRight : ChevronDown
  const done = useRef(false)
  if (editing) {
    done.current = false
    const finish = (name: string) => {
      if (done.current) return
      done.current = true
      onRename(name.trim() || section.name)
    }
    return (
      <Input
        ref={(el) => {
          if (el && document.activeElement !== el) {
            el.focus()
            el.select()
          }
        }}
        aria-label="Section name"
        defaultValue={section.name}
        className="h-8 select-text"
        onPointerDown={(e) => e.stopPropagation()}
        onBlur={(e) => finish(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === "Enter") finish(e.currentTarget.value)
          if (e.key === "Escape") {
            e.preventDefault()
            finish(section.name)
          }
        }}
      />
    )
  }
  const action = "grid size-6 shrink-0 place-items-center rounded-md opacity-0 group-hover/section:opacity-60 hover:!opacity-100 focus-visible:opacity-100"
  return (
    <div data-section={section.name} className="group/section flex h-8 items-center gap-1 px-1">
      <button type="button" aria-expanded={!section.collapsed} className="flex h-full min-w-0 flex-1 items-center gap-1 text-left font-medium" onClick={onToggle} onDoubleClick={onEdit}>
        <Chevron className="size-4 shrink-0" />
        <span className="truncate">{section.name}</span>
        <span className="text-muted-foreground font-normal">{section.pairs.length}</span>
      </button>
      <button type="button" aria-label={`Rename ${section.name}`} className={action} onPointerDown={(e) => e.stopPropagation()} onClick={onEdit}>
        <Pencil className="size-3.5" />
      </button>
      <button type="button" aria-label={`Delete section ${section.name}`} title="Delete section (its pairs stay)" className={action} onPointerDown={(e) => e.stopPropagation()} onClick={onDelete}>
        <X className="size-3.5" />
      </button>
    </div>
  )
}

export function PairSidebar({ instruments, watchlist, selected, filter, onFilter, onSelect, onChange, onSettings }: {
  instruments: Instrument[]
  watchlist: Watchlist
  selected: string | undefined
  /** Only pairs with this tag are listed. */
  filter: TagId | null
  onFilter: (tag: TagId | null) => void
  onSelect: (name: string) => void
  onChange: (next: Watchlist) => void
  onSettings: () => void
}) {
  const [query, setQuery] = useState("")
  const [renaming, setRenaming] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const sensors = useSensors(
    // A short movement is still a click.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  )

  const byName = new Map(instruments.map((i) => [i.name, i]))
  const listed = listedPairs(watchlist).filter((n) => byName.has(n))
  const tagged = (id: TagId) => listed.filter((n) => watchlist.tags[n] === id)
  // A filter whose last pair lost the tag lets go.
  const activeFilter = filter && tagged(filter).length ? filter : null

  const needle = query.replace(/[^a-z0-9]/gi, "").toLowerCase()
  const matches = (i: Instrument) =>
    `${i.name}${i.displayName}`.replace(/[^a-z0-9]/gi, "").toLowerCase().includes(needle)
  const searching = !!needle
  const found = listed.map((n) => byName.get(n)!).filter(matches)
  const others = instruments.filter((i) => !listed.includes(i.name) && matches(i))

  // Keep the chosen pair in view when stepping through the list by key.
  useEffect(() => {
    document.querySelector(`[data-pair="${selected}"]`)?.scrollIntoView({ block: "nearest" })
  }, [selected])

  const choose = (name: string) => {
    onSelect(name)
    setQuery("")
    input.current?.blur()
  }

  const row = (name: string) => {
    const instrument = byName.get(name)
    if (!instrument) return null
    return (
      <PairRow
        instrument={instrument}
        tag={watchlist.tags[name]}
        lastTag={watchlist.lastTag ?? TAGS[0].id}
        selected={name === selected}
        onSelect={() => choose(name)}
        onTag={(tag) => onChange(setTag(watchlist, name, tag))}
        onToggleTag={() => onChange(toggleTag(watchlist, name))}
        onRemove={() => onChange(removePair(watchlist, name))}
      />
    )
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over) onChange(moveRow(watchlist, String(active.id), String(over.id)))
  }

  const rows = rowsOf(watchlist).filter((key) => key.startsWith("section:") || byName.has(key))

  return (
    <Sidebar variant="floating">
      <SidebarHeader>
        <div className="flex items-center gap-1">
          <div className="relative min-w-0 flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-2 size-4" />
            <Input
              ref={input}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const first = found[0] ?? others[0]
                  if (first) choose(first.name)
                }
                if (e.key === "Escape") {
                  e.preventDefault()
                  setQuery("")
                  e.currentTarget.blur()
                }
              }}
              placeholder="Search pairs"
              aria-label="Search pairs"
              className="pl-8 select-text"
            />
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Settings" title="Settings" onClick={onSettings}>
            <Settings />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Add section"
            title="Add section"
            onClick={() => {
              const id = `section-${Date.now().toString(36)}`
              onChange(addSection(watchlist, id))
              setRenaming(id)
              setQuery("")
              onFilter(null)
            }}
          >
            <FolderPlus />
          </Button>
        </div>
        <div role="group" aria-label="Filter by tag" className="flex items-center gap-1 px-1">
          {TAGS.map((t) => {
            const count = tagged(t.id).length
            return (
              <button
                key={t.id}
                type="button"
                aria-label={`Show ${t.label} tag`}
                aria-pressed={activeFilter === t.id}
                disabled={!count}
                onClick={() => onFilter(activeFilter === t.id ? null : t.id)}
                className={cn("flex h-7 items-center gap-1 rounded-lg px-1.5 text-xs disabled:opacity-30", activeFilter === t.id && "selected")}
              >
                <Flag className="size-3.5" style={{ color: t.color, fill: t.color }} />
                {count || ""}
              </button>
            )
          })}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          {searching ? (
            <>
              <ul className="flex flex-col gap-0.5">
                {found.map((i) => (
                  <li key={i.name}>{row(i.name)}</li>
                ))}
              </ul>
              {!!others.length && <p className="text-muted-foreground px-2 pt-3 pb-1 text-xs">Not in your list</p>}
              <ul className="flex flex-col gap-0.5">
                {others.map((i) => (
                  <li key={i.name} className="hover:bg-sidebar-accent flex h-8 items-center gap-1 rounded-xl px-1">
                    <button type="button" aria-label={`Add ${i.displayName}`} title="Add to list" className="grid size-6 shrink-0 place-items-center" onClick={() => onChange(addPair(watchlist, i.name))}>
                      <Plus className="size-3.5" />
                    </button>
                    <button type="button" className="h-full flex-1 text-left" onClick={() => choose(i.name)}>
                      {i.displayName}
                    </button>
                  </li>
                ))}
              </ul>
              {!found.length && !others.length && <p className="text-muted-foreground p-2">No matching pair.</p>}
            </>
          ) : activeFilter ? (
            <ul className="flex flex-col gap-0.5">
              {tagged(activeFilter).map((name) => (
                <li key={name}>{row(name)}</li>
              ))}
            </ul>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={rows} strategy={verticalListSortingStrategy}>
                <ul className="flex flex-col gap-0.5">
                  {rows.map((key) => {
                    const section = watchlist.sections.find((s) => sectionKey(s.id) === key)
                    return (
                      <Sortable key={key} id={key} disabled={!!section && renaming === section.id}>
                        {section ? (
                          <SectionRow
                            section={section}
                            editing={renaming === section.id}
                            onToggle={() => onChange(updateSection(watchlist, section.id, { collapsed: !section.collapsed }))}
                            onEdit={() => setRenaming(section.id)}
                            onRename={(name) => {
                              setRenaming(null)
                              onChange(updateSection(watchlist, section.id, { name }))
                            }}
                            onDelete={() => onChange(removeSection(watchlist, section.id))}
                          />
                        ) : (
                          row(key)
                        )}
                      </Sortable>
                    )
                  })}
                </ul>
              </SortableContext>
            </DndContext>
          )}
          {!searching && !!instruments.length && !listed.length && (
            <p className="text-muted-foreground p-2">Your list is empty. Search for a pair to add it.</p>
          )}
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}
