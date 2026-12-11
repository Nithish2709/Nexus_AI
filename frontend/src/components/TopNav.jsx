import { Columns2, Menu, Moon, Settings, Sparkles, Sun } from 'lucide-react';
import { AgentSelector } from './AgentSelector';
import { ModelSelector } from './ModelSelector';

export function TopNav({
  agents,
  activeAgentId,
  onSelectAgent,
  agentCounts,
  models,
  selectedModel,
  onSelectModel,
  activeStreamMeta,
  theme,
  onToggleTheme,
  compareMode,
  onToggleCompareMode,
  onOpenSettings,
  onOpenMobileSidebar,
}) {
  const activeAgent = agents.find((a) => a.id === activeAgentId);

  return (
    <header className="h-14 shrink-0 px-3 md:px-5 border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/90 backdrop-blur-md flex items-center justify-between gap-3 z-30">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="md:hidden p-2 rounded-lg hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)]"
          aria-label="Open history sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-semibold tracking-tight text-[var(--text-primary)] text-base">
            Nexus<span className="text-[var(--accent)]">AI</span>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <AgentSelector
          agents={agents}
          activeAgentId={activeAgentId}
          onSelectAgent={onSelectAgent}
          agentCounts={agentCounts}
        />
      </div>

      <div className="flex items-center gap-1.5">
        <ModelSelector
          models={models}
          selectedModel={selectedModel}
          onSelectModel={onSelectModel}
          activeAgent={activeAgent}
          activeStreamMeta={activeStreamMeta}
        />

        <button
          type="button"
          onClick={onToggleCompareMode}
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
            compareMode
              ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
              : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
          }`}
          title="Send prompt to multiple agents side by side"
        >
          <Columns2 className="w-3.5 h-3.5" />
          <span>Compare</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="p-2 rounded-lg hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          aria-label="Toggle theme"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="p-2 rounded-lg hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          aria-label="Open settings"
          title="Settings & API status"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
