'use client';

import { useRef, useState } from 'react';
import { ImageOff, Link2, Loader2, Upload, X } from 'lucide-react';
import { uploadCafeImage } from '../utils/uploads';

/**
 * A shop item's photo for the kiosk: upload one, paste a link, or leave it
 * empty and the kiosk draws an icon.
 */
export function ItemPhotoField({
  cafeId,
  value,
  onChange,
  onError,
}: {
  cafeId: string;
  value: string;
  onChange: (url: string) => void;
  onError: (message: string | null) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    onError(null);
    try {
      const { url } = await uploadCafeImage(cafeId, file, 'item');
      onChange(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not upload that photo');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-[#f2f0ea]/70">Photo on the PC shop</label>
      <div className="flex gap-3">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden border border-[#f2f0ea]/10 bg-black/30">
          {value ? (
            <img src={value} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[#f2f0ea]/25">
              <ImageOff size={18} />
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 border border-[#d8ff3c]/40 px-2.5 py-1.5 text-xs font-bold text-[#d8ff3c] hover:bg-[#d8ff3c]/10 disabled:opacity-50"
            >
              {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
              {value ? 'Change photo' : 'Upload photo'}
            </button>
            <button
              type="button"
              onClick={() => setShowLink((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-[#f2f0ea]/50 hover:text-[#f2f0ea]/80"
            >
              <Link2 size={12} /> Link
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-[#f2f0ea]/50 hover:text-[#ff5c2b]"
              >
                <X size={12} /> Remove
              </button>
            )}
          </div>
          <p className="text-[11px] text-[#f2f0ea]/40">Optional. Square photos look best. Without one the PC shows an icon.</p>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => upload(e.target.files?.[0])}
          />
        </div>
      </div>
      {showLink && (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://…"
          className="mt-2 w-full border border-[#f2f0ea]/10 bg-[#f2f0ea]/[0.06] px-4 py-2 text-sm text-[#f2f0ea] placeholder-[#f2f0ea]/40 focus:border-[#d8ff3c] focus:outline-none"
        />
      )}
    </div>
  );
}
