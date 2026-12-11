import { useState } from 'react';
import { Check, MessageSquare, Pencil, Plus, Trash2, X } from 'lucide-react';

export function Sidebar({
  groupedConversations,
  activeConversationId,
  dbBackend = 'sqlite',
  onNewThread,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  isOpenMobile,
  onCloseMobile,
}) {
  const [editingId, setEditingId] = useState(null);
  const [draftTitle, setDraftTitle] = useState('');

  const startRename = (conv, e) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitRename = async (id, e) => {
    e?.stopPropagation();
    const trimmed = draftTitle.trim();
    if (trimmed) {
      await onRenameConversation(id, trimmed);
    }
    setEditingId(null);
  };

  const sidebarContent = (
    <aside className="flex flex-col h-full w-68 bg-[var(--bg-secondary)] border-r border-[var(--border-subtle)] select-none">
      <div className="p-3.5 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => {
            onNewThread();
            onCloseMobile();
          }}
          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-sm font-medium text-[var(--text-primary)] shadow-xs transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[var(--accent)]" />
          New thread
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="md:hidden p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {groupedConversations.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-[var(--text-secondary)]">
            No conversations yet. Start a thread below.
          </div>
        ) : (
          groupedConversations.map(([groupLabel, items]) => (
            <div key={groupLabel}>
              <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {groupLabel}
              </div>
              <div className="space-y-0.5">
                {items.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  const isEditing = editingId === conv.id;
                  return (
                    <div
                      key={conv.id}
                      onClick={() => {
                        if (!isEditing) {
                          onSelectConversation(conv.id, conv.active_agent_id);
                          onCloseMobile();
                        }
                      }}
                      className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium shadow-xs border border-[var(--border-subtle)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      {isEditing ? (
                        <div
                          className="flex-1 flex items-center gap-1 min-w-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(conv.id, e);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="w-full px-1.5 py-0.5 text-xs rounded border border-[var(--accent)] bg-[var(--bg-primary)] text-[var(--text-primary)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={(e) => commitRename(conv.id, e)}
                            className="p-1 text-[var(--accent)] hover:opacity-80"
                            aria-label="Save title"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="flex-1 truncate text-[13px]">{conv.title}</span>
                          <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => startRename(conv, e)}
                              className="p-1 rounded hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              title="Rename thread"
                              aria-label="Rename thread"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteConversation(conv.id);
                              }}
                              className="p-1 rounded hover:bg-red-500/10 text-[var(--text-secondary)] hover:text-red-500"
                              title="Delete thread"
                              aria-label="Delete thread"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-3 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] flex items-center justify-between">
        <span>Isolated agent contexts</span>
        <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          {dbBackend === 'postgresql' ? 'PostgreSQL' : 'SQLite'}
        </span>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden md:block h-full shrink-0">{sidebarContent}</div>
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
