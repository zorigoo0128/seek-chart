export const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform)

type KeyLike = Pick<KeyboardEvent, "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">

/** "Mod+Shift+KeyZ". Mod is ⌘ on macOS and Ctrl elsewhere. Null for a lone modifier. */
export function comboOf(e: KeyLike, mac = isMac): string | null {
  if (!e.code || /^(Shift|Control|Alt|Meta|OS)(Left|Right)?$|^CapsLock$/.test(e.code)) return null
  return [
    (mac ? e.metaKey : e.ctrlKey) && "Mod",
    mac && e.ctrlKey && "Ctrl",
    !mac && e.metaKey && "Meta",
    e.altKey && "Alt",
    e.shiftKey && "Shift",
    e.code,
  ]
    .filter(Boolean)
    .join("+")
}

/** Keys the system or the app needs for itself. */
export function isReserved(combo: string) {
  return /^(Shift\+)?(Tab|Enter)$|^Escape$|^Mod\+Key[QW]$/.test(combo)
}

const NAMES: Record<string, string> = {
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
}

export function comboLabel(combo: string, mac = isMac) {
  const symbols: Record<string, string> = mac
    ? { Mod: "⌘", Ctrl: "⌃", Alt: "⌥", Shift: "⇧" }
    : { Mod: "Ctrl", Meta: "Win" }
  return combo
    .split("+")
    .map((part) => symbols[part] ?? NAMES[part] ?? part.replace(/^(Key|Digit)/, ""))
    .join(mac ? "" : "+")
}
