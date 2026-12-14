import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm Switch',
  cancelLabel = 'Keep Imported Log',
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-md border border-amber-500/50 bg-[#0d1420] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1f2d42] px-4 py-3">
          <div className="flex items-center gap-2 text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            <h3 id="confirm-modal-title" className="text-sm font-semibold">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-4 py-4 text-xs leading-relaxed text-slate-300">
          {message}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[#1f2d42] px-4 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded border border-[#2c405e] bg-[#111a29] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#172336]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded border border-amber-500/50 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
