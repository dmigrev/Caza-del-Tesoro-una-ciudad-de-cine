import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Link2, Loader2, Trash2, X, ZoomIn } from 'lucide-react';
import { LIMITS } from '../types';
import { compressPhotoFile } from '../lib/image';
import { fetchStageMediaById, uploadStageMedia } from '../lib/firestoreApi';

// Simple in-memory cache so thumbnails don't re-fetch across tab switches
const mediaCache = new Map<string, { url: string; caption: string }>();

interface StageImagesGalleryProps {
  huntId: string;
  stageId: string;
  imageIds?: string[];
  imageUrls?: string[];
  editable?: boolean;
  onChange?: (next: { clueImageIds: string[]; clueImageUrls: string[] }) => void;
  compact?: boolean;
}

interface ResolvedImage {
  key: string;
  kind: 'media' | 'url';
  ref: string;
  src: string;
  caption: string;
}

export const StageImagesGallery: React.FC<StageImagesGalleryProps> = ({
  huntId,
  stageId,
  imageIds = [],
  imageUrls = [],
  editable = false,
  onChange,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loadedMedia, setLoadedMedia] = useState<Record<string, { url: string; caption: string }>>({});
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [urlOpen, setUrlOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [lightbox, setLightbox] = useState<ResolvedImage | null>(null);

  const idsKey = imageIds.join('|');

  useEffect(() => {
    if (imageIds.length === 0) return;
    let cancelled = false;

    const loadAll = async () => {
      const next: Record<string, { url: string; caption: string }> = {};
      for (const id of imageIds) {
        const cacheKey = `${huntId}/${id}`;
        const cached = mediaCache.get(cacheKey);
        if (cached) {
          next[id] = cached;
          continue;
        }
        const doc = await fetchStageMediaById(huntId, id);
        if (doc?.dataUrl) {
          const entry = { url: doc.dataUrl, caption: doc.caption || '' };
          mediaCache.set(cacheKey, entry);
          next[id] = entry;
        }
      }
      if (!cancelled) {
        setLoadedMedia((prev) => ({ ...prev, ...next }));
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [huntId, idsKey]);

  const resolved: ResolvedImage[] = [];
  imageIds.forEach((id) => {
    const entry = loadedMedia[id];
    resolved.push({
      key: `m_${id}`,
      kind: 'media',
      ref: id,
      src: entry?.url ?? '',
      caption: entry?.caption ?? '',
    });
  });
  imageUrls.forEach((url, idx) => {
    if (!url) return;
    resolved.push({
      key: `u_${idx}_${url}`,
      kind: 'url',
      ref: url,
      src: url,
      caption: '',
    });
  });

  const totalCount = imageIds.length + imageUrls.length;
  const remainingSlots = Math.max(0, LIMITS.STAGE_IMAGES_MAX - totalCount);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || !onChange || remainingSlots <= 0) return;
    setUploadError(null);
    setUploading(true);
    try {
      const selected = Array.from(files).slice(0, remainingSlots);
      const newIds: string[] = [];
      for (const file of selected) {
        const compressed = await compressPhotoFile(file);
        const mediaId = await uploadStageMedia({
          huntId,
          stageId,
          dataUrl: compressed.dataUrl,
          width: compressed.width,
          height: compressed.height,
          caption: file.name.slice(0, 120),
        });
        mediaCache.set(`${huntId}/${mediaId}`, {
          url: compressed.dataUrl,
          caption: file.name.slice(0, 120),
        });
        setLoadedMedia((prev) => ({
          ...prev,
          [mediaId]: { url: compressed.dataUrl, caption: file.name.slice(0, 120) },
        }));
        newIds.push(mediaId);
      }
      onChange({
        clueImageIds: [...imageIds, ...newIds].slice(0, LIMITS.STAGE_IMAGES_MAX),
        clueImageUrls: [...imageUrls],
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddUrl = () => {
    if (!onChange || remainingSlots <= 0) return;
    const trimmed = urlInput.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      setUploadError('Introduce una dirección válida que empiece por https:// o http://');
      return;
    }
    setUploadError(null);
    onChange({
      clueImageIds: [...imageIds],
      clueImageUrls: [...imageUrls, trimmed].slice(0, LIMITS.STAGE_IMAGES_MAX),
    });
    setUrlInput('');
    setUrlOpen(false);
  };

  const handleRemove = (item: ResolvedImage) => {
    if (!onChange) return;
    if (item.kind === 'media') {
      const nextIds = imageIds.filter((id) => id !== item.ref);
      onChange({ clueImageIds: nextIds, clueImageUrls: [...imageUrls] });
    } else {
      const nextUrls = imageUrls.filter((u) => u !== item.ref);
      onChange({ clueImageIds: [...imageIds], clueImageUrls: nextUrls });
    }
  };

  if (!editable && resolved.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {editable && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-medium text-[#57524A]">
            Imágenes de la etapa ({totalCount}/{LIMITS.STAGE_IMAGES_MAX})
          </label>
          <div className="flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleUploadFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploading || remainingSlots <= 0}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDCB] bg-white px-2.5 text-xs font-medium text-[#7A5900] hover:bg-[#FFF3CC] disabled:opacity-45"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
              Subir imagen
            </button>
            <button
              type="button"
              disabled={remainingSlots <= 0}
              onClick={() => {
                setUrlOpen((v) => !v);
                setUploadError(null);
              }}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDCB] bg-white px-2.5 text-xs font-medium text-[#57524A] hover:bg-[#F2ECE0] disabled:opacity-45"
            >
              <Link2 className="w-3.5 h-3.5" />
              URL
            </button>
          </div>
        </div>
      )}

      {editable && urlOpen && (
        <div className="flex items-center gap-2">
          <input
            type="url"
            placeholder="https://…/imagen.jpg"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="flex-1 min-h-[38px] rounded-lg border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-xs text-[#262626] focus:outline-none focus:border-[#C99B1D] focus:bg-white"
          />
          <button
            type="button"
            onClick={handleAddUrl}
            className="min-h-[38px] px-3 rounded-lg bg-[#FED560] text-[#262626] text-xs font-medium hover:bg-[#F2C541]"
          >
            Añadir
          </button>
        </div>
      )}

      {uploadError && (
        <p role="alert" className="text-xs font-medium text-[#9E2A2B]">
          {uploadError}
        </p>
      )}

      {resolved.length > 0 ? (
        <div className={`grid gap-2.5 ${compact || resolved.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {resolved.map((item) => (
            <div
              key={item.key}
              className="group relative rounded-xl overflow-hidden border border-[#E4DDCB] bg-[#FAF7EE]"
            >
              {item.src ? (
                <button
                  type="button"
                  onClick={() => setLightbox(item)}
                  className="w-full block text-left relative"
                  aria-label="Ampliar imagen"
                >
                  <img
                    src={item.src}
                    alt={item.caption || 'Imagen de la pista'}
                    referrerPolicy="no-referrer"
                    className={`w-full object-cover ${compact ? 'h-28' : editable ? 'h-32' : 'max-h-64'}`}
                  />
                  <span className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/55 text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </span>
                </button>
              ) : (
                <div className={`w-full flex items-center justify-center text-[#57524A] ${compact ? 'h-28' : 'h-32'}`}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                </div>
              )}

              {editable && (
                <button
                  type="button"
                  onClick={() => handleRemove(item)}
                  aria-label="Eliminar imagen"
                  className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-[#9E2A2B]/90 text-white flex items-center justify-center hover:bg-[#7d1f20]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : editable ? (
        <p className="text-[11px] text-[#57524A] bg-[#FAF7EE] border border-dashed border-[#E4DDCB] rounded-xl px-3 py-2.5">
          Sin imágenes todavía. Sube fotografías históricas, planos o vuelve a importar el archivo <span className="font-mono">.mbz</span> de Moodle para extraer sus imágenes automáticamente.
        </p>
      ) : null}

      {lightbox && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Cerrar imagen"
              className="self-end w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightbox.src}
              alt={lightbox.caption || 'Imagen ampliada de la etapa'}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[78vh] rounded-xl object-contain bg-[#262626]"
            />
            {lightbox.caption && (
              <p className="text-xs text-white/85 text-center">{lightbox.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
