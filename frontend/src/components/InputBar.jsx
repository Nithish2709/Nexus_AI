import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ImagePlus, Loader2, Square } from 'lucide-react';
import { AgentSelector } from './AgentSelector';
import { ImagePreview } from './ImagePreview';
import { VoiceRecorder } from './VoiceRecorder';

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export function InputBar({
  agents,
  activeAgentId,
  onSelectAgent,
  agentCounts,
  compareMode,
  compareAgentIds,
  isStreaming,
  onStopStreaming,
  onSend,
  onUploadImage,
  voiceRecorder,
  onError,
}) {
  const [text, setText] = useState('');
  const [attachedImages, setAttachedImages] = useState([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        onError?.(`"${file.name}" is not supported. Use PNG, JPG, or WEBP.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        onError?.(`"${file.name}" exceeds the 5 MB image size limit.`);
        continue;
      }

      setUploadingCount((c) => c + 1);
      try {
        const previewUrl = URL.createObjectURL(file);
        const uploaded = await onUploadImage(file);
        setAttachedImages((prev) => [...prev, { ...uploaded, previewUrl }]);
        if (activeAgentId !== 'vision' && !compareMode) {
          onSelectAgent('vision');
        }
      } catch (err) {
        onError?.(err.message || 'Image upload failed');
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles = [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      handleFiles(imageFiles);
    }
  };

  const handleSubmit = async () => {
    const trimmed = text.trim();
    if ((!trimmed && attachedImages.length === 0) || isStreaming || uploadingCount > 0) {
      return;
    }
    const imgs = [...attachedImages];
    setText('');
    setAttachedImages([]);
    await onSend({ message: trimmed, images: imgs });
  };

  const handleVoiceStop = async () => {
    const transcript = await voiceRecorder.stopRecording();
    if (transcript && transcript.trim()) {
      const cleaned = transcript.trim();
      setText('');
      const imgs = [...attachedImages];
      setAttachedImages([]);
      await onSend({ message: cleaned, images: imgs });
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const activeAgent = agents.find((a) => a.id === activeAgentId);
  const placeholder = compareMode
    ? `Compare across ${compareAgentIds.length} agents...`
    : `Ask ${activeAgent?.name || 'AI'} anything...`;

  return (
    <div className="shrink-0 w-full px-3 md:px-6 pb-4 pt-2 bg-gradient-to-t from-[var(--bg-primary)] via-[var(--bg-primary)] to-transparent">
      <div className="max-w-3xl mx-auto">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border bg-[var(--bg-elevated)] shadow-lg transition-all ${
            isDragging
              ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
              : 'border-[var(--border-subtle)] focus-within:border-[var(--accent)]'
          }`}
        >
          <ImagePreview
            images={attachedImages}
            onRemove={(id) =>
              setAttachedImages((prev) => prev.filter((img) => img.image_id !== id))
            }
          />

          <div className="px-3.5 pt-3 pb-1">
            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={placeholder}
              disabled={voiceRecorder.isRecording || voiceRecorder.isTranscribing}
              className="w-full resize-none bg-transparent text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none max-h-44 leading-relaxed"
            />
          </div>

          <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isStreaming}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer"
                title="Attach image (PNG, JPG, WEBP up to 5 MB)"
                aria-label="Attach image"
              >
                {uploadingCount > 0 ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                ) : (
                  <ImagePlus className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">Image</span>
              </button>

              <AgentSelector
                agents={agents}
                activeAgentId={activeAgentId}
                onSelectAgent={onSelectAgent}
                agentCounts={agentCounts}
                compact
                upward
              />
            </div>

            <div className="flex items-center gap-1.5">
              <VoiceRecorder
                isRecording={voiceRecorder.isRecording}
                isTranscribing={voiceRecorder.isTranscribing}
                durationSec={voiceRecorder.durationSec}
                onStart={voiceRecorder.startRecording}
                onStop={handleVoiceStop}
                disabled={isStreaming}
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  className="p-2 rounded-full bg-neutral-700 text-white hover:bg-neutral-600 transition-colors cursor-pointer"
                  title="Stop generating"
                  aria-label="Stop generating"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={
                    (!text.trim() && attachedImages.length === 0) ||
                    uploadingCount > 0 ||
                    voiceRecorder.isRecording ||
                    voiceRecorder.isTranscribing
                  }
                  className="p-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-35 text-white transition-colors cursor-pointer"
                  title="Send message (Enter)"
                  aria-label="Send message"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="mt-1.5 text-center text-[11px] text-[var(--text-secondary)]">
          Enter to send · Shift+Enter for new line · Drag, drop, or paste images (max 5 MB)
        </div>
      </div>
    </div>
  );
}
