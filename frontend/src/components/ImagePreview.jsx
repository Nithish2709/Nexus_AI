import { X } from 'lucide-react';

export function ImagePreview({ images, onRemove }) {
  if (!images || images.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 px-3 pt-3 pb-1">
      {images.map((img) => (
        <div
          key={img.image_id}
          className="relative group rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-secondary)] w-16 h-16 shrink-0"
        >
          <img
            src={img.previewUrl || img.url}
            alt={img.filename}
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={() => onRemove(img.image_id)}
            className="absolute top-1 right-1 p-0.5 rounded-full bg-black/70 text-white opacity-90 hover:opacity-100 transition-opacity cursor-pointer"
            aria-label={`Remove ${img.filename}`}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
