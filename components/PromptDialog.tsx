"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

const inputClass =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 dark:border-warmblack-edge dark:bg-warmblack-deep";

type Props = {
  open: boolean;
  title: string;
  label: string;
  initialValue?: string;
  placeholder?: string;
  maxLength?: number;
  submitLabel: string;
  /** Optional second action, such as "Remove link". Runs without validating the input. */
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** Return an error message to keep the dialog open, or null to accept the value and close. */
  onSubmit: (value: string) => string | null;
  onClose: () => void;
};

/** A small form in the same style as the sign-up dialog, used in place of the browser's prompt box. */
export default function PromptDialog({
  open,
  title,
  label,
  initialValue = "",
  placeholder,
  maxLength,
  submitLabel,
  secondaryLabel,
  onSecondary,
  onSubmit,
  onClose,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);

  // Keep the native dialog in step with the `open` prop, and start each opening from a clean form.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setValue(initialValue);
      setError(null);
      dialog.showModal();
      // Select the text so typing replaces it.
      requestAnimationFrame(() => dialog.querySelector("input")?.select());
    }
    if (!open && dialog.open) dialog.close();
    // initialValue is read when the dialog opens, not on every change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const problem = onSubmit(value);
    setError(problem);
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="prompt-title"
      className="m-auto w-[min(92vw,24rem)] rounded-xl border border-stone-300 bg-stone-50 p-0 text-stone-900 shadow-2xl backdrop:bg-black/40 dark:border-warmblack-edge dark:bg-warmblack dark:text-stone-100"
    >
      <form onSubmit={submit} className="p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id="prompt-title" className="text-lg font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1 rounded-md px-2 py-1 text-stone-500 hover:bg-stone-200 dark:hover:bg-warmblack-hover"
          >
            ✕
          </button>
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-medium">{label}</span>
          <input
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={placeholder}
            maxLength={maxLength}
            autoComplete="off"
            spellCheck={false}
            className={inputClass}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "prompt-error" : undefined}
          />
        </label>

        {error && (
          <p id="prompt-error" role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="mt-5 flex items-center justify-between gap-2">
          <div>
            {secondaryLabel && onSecondary && (
              <button
                type="button"
                onClick={onSecondary}
                className="rounded-md px-3 py-2 text-sm text-red-700 hover:bg-stone-200 dark:text-red-300 dark:hover:bg-warmblack-hover"
              >
                {secondaryLabel}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-3 py-2 text-sm text-stone-600 hover:bg-stone-200 dark:text-stone-300 dark:hover:bg-warmblack-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-stone-900 hover:bg-amber-400"
            >
              {submitLabel}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
