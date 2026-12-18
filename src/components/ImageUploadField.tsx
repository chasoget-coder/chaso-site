import {AlertTriangle, Upload} from 'lucide-react';
import {ChangeEvent, DragEvent, useState} from 'react';
import {processImageUploadToDataUrl, sanitizeImageSrc} from '../utils/safeUrl';
import {FieldLabel} from './FieldHint';

interface ImageUploadFieldProps {
  label: string;
  hint: string;
  value: string;
  onChange: (nextValue: string) => void;
  maxChars: number;
  maxSides: number[];
  previewClassName?: string;
  urlPlaceholder?: string;
  helperText?: string;
}

export function ImageUploadField({
  label,
  hint,
  value,
  onChange,
  maxChars,
  maxSides,
  previewClassName = 'h-16 w-16',
  urlPlaceholder = 'https://... or /images/...',
  helperText = 'Drag & drop or choose .png, .jpg, or .webp — PNG transparency preserved.',
}: ImageUploadFieldProps) {
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [warningNote, setWarningNote] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);

  const safePreview = sanitizeImageSrc(value);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErrorNote(null);
    setWarningNote(null);
    setStatusNote(null);
    try {
      const processed = await processImageUploadToDataUrl(file, {maxChars, maxSides});
      onChange(processed.dataUrl);
      if (processed.wasOverTwoMb) {
        setWarningNote(
          `Original file was over 2 MB — automatically resized to ~${processed.approxKb} KB (${processed.formatLabel}) so pages load fast.`,
        );
      } else {
        setStatusNote(`Ready (~${processed.approxKb} KB · ${processed.formatLabel}). Save to publish live.`);
      }
    } catch (err) {
      setErrorNote(
        err instanceof Error ? err.message : 'Could not process that image file.',
      );
    } finally {
      setBusy(false);
    }
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void handleFile(file);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFile(file);
  };

  return (
    <div>
      <FieldLabel text={label} hint={hint} />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`mt-1.5 flex flex-wrap items-center gap-4 rounded-xl border p-3 transition-colors ${
          dragging
            ? 'border-[#7A5237] border-dashed bg-[#E5DFD3]'
            : 'border-[#3B2A20]/15 bg-[#EFEAE0]'
        }`}
      >
        {/* Subtle checkerboard shows real PNG transparency */}
        <div
          className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#3B2A20]/15 ${previewClassName}`}
          style={{
            backgroundImage:
              'linear-gradient(45deg, #E5DFD3 25%, transparent 25%), linear-gradient(-45deg, #E5DFD3 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E5DFD3 75%), linear-gradient(-45deg, transparent 75%, #E5DFD3 75%)',
            backgroundSize: '12px 12px',
            backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
            backgroundColor: '#F6F3EC',
          }}
        >
          {safePreview ? (
            <img
              src={safePreview}
              alt={`${label} preview`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="font-mono text-[10px] text-[#5E564D]">No img</span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#3B2A20]/20 bg-[#F6F3EC] px-3 py-1.5 text-xs font-medium text-[#3B2A20] transition-colors hover:bg-[#E5DFD3]">
              <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{busy ? 'Processing…' : value ? 'Replace image' : 'Upload image'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                disabled={busy}
                onChange={onInputChange}
                className="sr-only"
              />
            </label>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setStatusNote(null);
                  setWarningNote(null);
                  setErrorNote(null);
                }}
                className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#7A3520] hover:bg-[#F6E8E4]"
              >
                Remove
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowUrlInput((prev) => !prev)}
              className="text-xs text-[#5E564D] underline underline-offset-4 hover:text-[#3B2A20]"
            >
              {showUrlInput ? 'Hide URL field' : 'Or paste URL'}
            </button>
          </div>

          <p className="text-xs text-[#5E564D]">{statusNote ?? helperText}</p>

          {warningNote && (
            <p className="inline-flex items-start gap-1.5 text-xs font-medium text-[#7A5237]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span>{warningNote}</span>
            </p>
          )}
          {errorNote && (
            <p role="alert" className="text-xs font-medium text-[#7A3520]">
              {errorNote}
            </p>
          )}
        </div>
      </div>

      {showUrlInput && (
        <input
          type="text"
          value={value.startsWith('data:') ? '' : value}
          onChange={(e) => {
            setStatusNote(null);
            setWarningNote(null);
            onChange(e.target.value);
          }}
          placeholder={urlPlaceholder}
          className="mt-2 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
        />
      )}
    </div>
  );
}
