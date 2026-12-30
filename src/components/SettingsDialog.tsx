import { Clock, Info, KeyRound, Keyboard, LineChart, PenTool } from "lucide-react"
import { useState } from "react"

import { AboutTab } from "@/components/settings/AboutTab"
import { AuthTab } from "@/components/settings/AuthTab"
import { ChartTab } from "@/components/settings/ChartTab"
import { ShortcutsTab } from "@/components/settings/ShortcutsTab"
import { TimeframesTab } from "@/components/settings/TimeframesTab"
import { ToolsTab } from "@/components/settings/ToolsTab"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@/components/ui/sidebar"
import type { Preferences } from "@/lib/preferences"
import type { SettingsView } from "@/lib/types"

const TABS = [
  { id: "auth", label: "Auth", icon: KeyRound },
  { id: "shortcuts", label: "Shortcuts", icon: Keyboard },
  { id: "timeframes", label: "Timeframes", icon: Clock },
  { id: "tools", label: "Tools", icon: PenTool },
  { id: "chart", label: "Chart view", icon: LineChart },
  { id: "about", label: "About", icon: Info },
] as const

export type SettingsTab = (typeof TABS)[number]["id"]

/** Settings with its own tab sidebar, after shadcn's sidebar-13. Changes apply at once. */
export function SettingsDialog({ tab, onTab, settings, onSaved, preferences, onChange }: {
  /** The open tab, or null when the dialog is closed. */
  tab: SettingsTab | null
  onTab: (tab: SettingsTab | null) => void
  settings: SettingsView | null
  onSaved: () => void
  preferences: Preferences
  onChange: (next: Preferences) => void
}) {
  const [recording, setRecording] = useState<string | null>(null)
  const go = (next: SettingsTab | null) => {
    setRecording(null)
    onTab(next)
  }
  const title = TABS.find((t) => t.id === tab)?.label
  const props = { preferences, onChange }

  return (
    <Dialog open={tab !== null} onOpenChange={(open) => !open && go(null)}>
      <DialogContent
        movable
        // Lighter than usual, so chart changes can be seen behind the dialog.
        overlayClassName="!bg-black/20 !backdrop-blur-none"
        className="!max-w-[760px] overflow-hidden !p-0"
        onEscapeKeyDown={(e) => recording && e.preventDefault()}
      >
        <DialogTitle className="sr-only">Settings</DialogTitle>
        <DialogDescription className="sr-only">Account, shortcuts, timeframes, tools and chart appearance.</DialogDescription>
        <SidebarProvider className="h-[min(520px,85vh)] min-h-0 items-stretch">
          <Sidebar collapsible="none" className="w-44 border-r bg-transparent">
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {TABS.map(({ id, label, icon: Icon }) => (
                      <SidebarMenuItem key={id}>
                        <SidebarMenuButton isActive={id === tab} onClick={() => go(id)}>
                          <Icon />
                          <span>{label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </SidebarContent>
          </Sidebar>
          <main className="flex min-w-0 flex-1 flex-col">
            <h2 className="px-5 pt-5 pb-3 text-base font-medium">{title}</h2>
            <div key={tab} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5 pb-5">
              {tab === "auth" && <AuthTab settings={settings} onSaved={onSaved} />}
              {tab === "shortcuts" && <ShortcutsTab {...props} recording={recording} onRecording={setRecording} />}
              {tab === "timeframes" && <TimeframesTab {...props} />}
              {tab === "tools" && <ToolsTab {...props} />}
              {tab === "chart" && <ChartTab {...props} />}
              {tab === "about" && <AboutTab />}
            </div>
          </main>
        </SidebarProvider>
      </DialogContent>
    </Dialog>
  )
}
