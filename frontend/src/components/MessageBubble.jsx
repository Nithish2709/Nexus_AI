import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AgentIcon, getAgentAccentClass } from './AgentIcon';

function CodeBlock({ children, className, ...props }) {
  const [copied, setCopied] = useState(false);
  const codeText = String(children).replace(/\n$/, '');
  const langMatch = /language-(\w+)/.exec(className || '');
  const isBlock = Boolean(langMatch) || codeText.includes('\n');

  if (!isBlock) {
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  }

  const handleCopy = () => {
    navigator.clipboard?.writeText(codeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[#141618]">
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-[#1d2023] text-xs text-neutral-400 border-b border-white/10">
        <span className="font-mono uppercase text-[11px]">{langMatch?.[1] || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre>
        <code className={className} {...props}>
          {children}
        </code>
      </pre>
    </div>
  );
}

export function MessageBubble({
  message,
  agent,
  onFollowupClick,
  onSpeak,
  isSpeaking,
}) {
  const [copiedMsg, setCopiedMsg] = useState(false);

  if (message.role === 'user') {
    return (
      <div className="pt-4 pb-2">
        {message.image_ids?.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {message.image_ids.map((id) => (
              <img
                key={id}
                src={`/api/upload/${id}`}
                alt="Attached"
                className="max-h-48 rounded-xl border border-[var(--border-subtle)] object-cover shadow-xs"
              />
            ))}
          </div>
        )}
        <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-[var(--text-primary)] leading-snug">
          {message.content}
        </h2>
      </div>
    );
  }

  const meta = message.metadata || {};
  const citations = meta.citations || [];
  const followups = meta.followups || [];

  const handleCopyResponse = () => {
    navigator.clipboard?.writeText(message.content || '');
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 1600);
  };

  return (
    <div className="pb-6 border-b border-[var(--border-subtle)]/70 last:border-b-0">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className={`p-1 rounded-lg border ${getAgentAccentClass(agent?.accent)}`}>
            <AgentIcon icon={agent?.icon} className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            {agent?.name || 'Assistant'}
          </span>
          {meta.provider && (
            <span
              className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)]"
              title={meta.fallback_reason || undefined}
            >
              {meta.provider}
              {meta.model ? ` · ${meta.model}` : ''}
            </span>
          )}
          {meta.fallback_used && (
            <span
              className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400"
              title={meta.fallback_reason || 'Switched to fallback model'}
            >
              {meta.fallback_from ? `Switched from ${meta.fallback_from}` : 'Auto-switched'}
            </span>
          )}
        </div>

        {!message.streaming && message.content && (
          <div className="flex items-center gap-1">
            {onSpeak && (
              <button
                type="button"
                onClick={() => onSpeak(message.content)}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer"
                title={isSpeaking ? 'Stop speaking' : 'Read aloud'}
                aria-label="Read response aloud"
              >
                {isSpeaking ? (
                  <VolumeX className="w-3.5 h-3.5 text-[var(--accent)]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyResponse}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer"
              title="Copy answer"
              aria-label="Copy answer"
            >
              {copiedMsg ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        )}
      </div>

      {citations.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {citations.map((cite, idx) => (
            <a
              key={`${cite.title}-${idx}`}
              href={cite.url || '#'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent)] text-xs text-[var(--text-primary)] transition-colors"
            >
              <span className="w-4 h-4 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-semibold flex items-center justify-center">
                {idx + 1}
              </span>
              <span className="truncate max-w-44">{cite.title}</span>
              {cite.url && <ExternalLink className="w-3 h-3 text-[var(--text-secondary)]" />}
            </a>
          ))}
        </div>
      )}

      {message.streaming && !message.content ? (
        <div className="space-y-2.5 py-2 animate-pulse">
          <div className="h-3.5 bg-[var(--bg-secondary)] rounded w-5/6" />
          <div className="h-3.5 bg-[var(--bg-secondary)] rounded w-4/6" />
          <div className="h-3.5 bg-[var(--bg-secondary)] rounded w-3/6" />
        </div>
      ) : (
        <div className="markdown-body text-[var(--text-primary)]">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
            components={{ code: CodeBlock }}
          >
            {message.content || ''}
          </ReactMarkdown>
          {message.streaming && (
            <span className="inline-block w-2 h-4 ml-1 align-middle bg-[var(--accent)] animate-pulse rounded-xs" />
          )}
        </div>
      )}

      {!message.streaming && followups.length > 0 && onFollowupClick && (
        <div className="mt-4 pt-3 border-t border-[var(--border-subtle)]/50">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
            Related follow-ups
          </div>
          <div className="flex flex-wrap gap-2">
            {followups.map((question, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onFollowupClick(question)}
                className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/70 hover:bg-[var(--bg-elevated)] hover:border-[var(--accent)] text-xs text-[var(--text-primary)] text-left transition-all cursor-pointer"
              >
                <span>{question}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--accent)] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
