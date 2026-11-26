"use client";

import {
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type InputHTMLAttributes,
} from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Every place a person adds a file looks the same: a dotted box (the look of the payment screenshot box), an upload arrow, a bold title and a
 * small hint. Use `DropZone` for the box, `FileDrop` when the box itself is the file chooser, and `dropButtonClass` for a small inline trigger.
 */
export const DROP_BOX =
  "rounded-2xl border-2 border-dashed border-[#9db4d3] bg-[#f2f7fd]";
export const dropButtonClass =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#9db4d3] bg-[#f2f7fd] px-3 py-2 text-sm font-semibold text-[#183b68] active:bg-[#e6eefa] disabled:opacity-60";

export function UploadArrow({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#1f4e85"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        d="M12 16V5m0 0l-4 4m4-4l4 4M5 19h14"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type ZoneProps = {
  title?: ReactNode;
  hint?: ReactNode;
  /** Buttons, a preview or the file input itself. */
  children?: ReactNode;
  /** "label": a tap target for the file input with this id (or one inside). "button": a tap target that runs onClick. "box": only a frame around what is inside. */
  kind?: "label" | "button" | "box";
  htmlFor?: string;
  onClick?: () => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  testid?: string;
};

export function DropZone({
  title,
  hint,
  children,
  kind = "box",
  htmlFor,
  onClick,
  disabled,
  compact,
  className = "",
  testid,
}: ZoneProps) {
  const size = compact ? "min-h-[6rem] py-3" : "min-h-[9.5rem] py-4";
  const body = (
    <>
      {kind !== "box" || title ? (
        <UploadArrow size={compact ? 26 : 30} />
      ) : null}
      {title ? (
        <span className="mt-1.5 text-[15px] leading-tight font-bold text-[#183b68]">
          {title}
        </span>
      ) : null}
      {hint ? (
        <span className="mt-1 text-xs text-[#4a5668]">{hint}</span>
      ) : null}
      {children}
    </>
  );
  const base = `${DROP_BOX} flex flex-col items-center justify-center px-3 text-center ${size} ${className}`;
  if (kind === "label")
    return (
      <label
        htmlFor={htmlFor}
        className={`${base} cursor-pointer active:bg-[#e6eefa]`}
        data-testid={testid}
      >
        {body}
      </label>
    );
  if (kind === "button")
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`${base} w-full cursor-pointer active:bg-[#e6eefa] disabled:opacity-60`}
        data-testid={testid}
      >
        {body}
      </button>
    );
  return (
    <div className={`${DROP_BOX} px-3 py-3 ${className}`} data-testid={testid}>
      {title || hint ? (
        <div className="mb-2 flex flex-col items-center text-center">
          {title ? (
            <span className="text-[15px] leading-tight font-bold text-[#183b68]">
              {title}
            </span>
          ) : null}
          {hint ? (
            <span className="mt-1 text-xs text-[#4a5668]">{hint}</span>
          ) : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** A dotted box that is itself the file chooser: tap it, pick a file, and the box shows the file's name. */
export function FileDrop({
  title,
  hint,
  inputRef,
  onFile,
  compact = true,
  testid,
  boxTestid,
  boxClassName = "",
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "title"> & {
  title: ReactNode;
  hint?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
  onFile?: (file: File | undefined) => void;
  compact?: boolean;
  testid?: string;
  boxTestid?: string;
  boxClassName?: string;
}) {
  const t = useT();
  const [name, setName] = useState<string | null>(null);
  const own = useRef<HTMLInputElement>(null);
  return (
    <label
      className={`${DROP_BOX} flex cursor-pointer flex-col items-center justify-center px-3 text-center active:bg-[#e6eefa] ${compact ? "min-h-[6rem] py-3" : "min-h-[9.5rem] py-4"} ${boxClassName}`}
      data-testid={boxTestid}
    >
      <input
        {...input}
        ref={(el) => {
          own.current = el;
          if (typeof inputRef === "function") inputRef(el);
          else if (inputRef)
            (inputRef as { current: HTMLInputElement | null }).current = el;
        }}
        type="file"
        className="sr-only"
        data-testid={testid}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          setName(f ? f.name : null);
          onFile?.(f);
          input.onChange?.(e);
        }}
      />
      <UploadArrow size={compact ? 26 : 30} />
      {name ? (
        <>
          <span
            className="mt-1.5 max-w-full truncate text-[15px] leading-tight font-bold text-[#183b68]"
            data-testid="file-drop-name"
          >
            ✓ {name}
          </span>
          <span className="mt-1 text-xs font-semibold text-brand-700 underline">
            {t("fdChange")}
          </span>
        </>
      ) : (
        <>
          <span className="mt-1.5 text-[15px] leading-tight font-bold text-[#183b68]">
            {title}
          </span>
          {hint ? (
            <span className="mt-1 text-xs text-[#4a5668]">{hint}</span>
          ) : null}
        </>
      )}
    </label>
  );
}
