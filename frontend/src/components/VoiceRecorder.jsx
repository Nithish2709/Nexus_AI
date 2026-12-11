import { Loader2, Mic, Square } from 'lucide-react';

export function VoiceRecorder({
  isRecording,
  isTranscribing,
  durationSec,
  onStart,
  onStop,
  disabled,
}) {
  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  if (isTranscribing) {
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--bg-secondary)] text-xs text-[var(--text-secondary)]">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
        <span>Transcribing...</span>
      </div>
    );
  }

  if (isRecording) {
    return (
      <button
        type="button"
        onClick={onStop}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-500/15 border border-red-500/40 text-red-500 text-xs font-medium hover:bg-red-500/20 transition-colors cursor-pointer"
        title="Stop recording and transcribe"
      >
        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
        <span>{formatTime(durationSec)}</span>
        <Square className="w-3 h-3 fill-current" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onStart}
      disabled={disabled}
      className="p-2 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-40 transition-colors cursor-pointer"
      title="Voice input (Groq Whisper)"
      aria-label="Start voice recording"
    >
      <Mic className="w-4 h-4" />
    </button>
  );
}
