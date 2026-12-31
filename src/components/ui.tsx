import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { SEVERITIES } from '../constants';
import type { Severity } from '../types';

const VARIANTS = {
  primary: 'bg-forest text-white hover:bg-forest-dark disabled:bg-[#86998a]',
  secondary: 'border border-[#86998a] bg-white hover:bg-leaf disabled:text-[#86998a] disabled:hover:bg-white',
  ghost: 'text-forest hover:bg-leaf disabled:text-[#86998a] disabled:hover:bg-transparent',
  danger: 'text-muted hover:bg-leaf hover:text-ink disabled:text-[#86998a] disabled:hover:bg-transparent',
};

export function Button({
  variant = 'secondary', className = '', type = 'button', ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export function IconButton({
  label, className = '', ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & { label: string }) {
  return (
    <button
      type="button" aria-label={label} title={label}
      className={`grid size-10 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-leaf hover:text-ink disabled:opacity-40 ${className}`}
      {...props}
    />
  );
}

/** Tlačítko, které otevře výběr souboru. Stejný soubor jde vybrat i podruhé. */
export function FileButton({ accept, onFile, ...props }: { accept: string; onFile: (file: File) => void } & Parameters<typeof Button>[0]) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button {...props} onClick={() => input.current?.click()} />
      <input
        ref={input} type="file" accept={accept} hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
    </>
  );
}

export function Dialog({
  title, onClose, children, footer, wide = false,
}: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-1rem)] flex-col overflow-hidden rounded-xl bg-white text-ink open:flex ${wide ? 'max-w-3xl' : 'max-w-xl'}`}
    >
      <header className="flex items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5">
        <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
        <IconButton label="Zavřít" onClick={onClose}><X size={20} /></IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
    </dialog>
  );
}

const parse = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() === '' || !Number.isFinite(n) || n < 0 ? null : n;
};

/** Číselné pole s českou desetinnou čárkou. Prázdný text posílá null. */
export function NumberField({
  value, onChange, integer = false, max, className = '', ...props
}: {
  value: number | null; onChange: (n: number | null) => void; integer?: boolean; max?: number;
  id?: string; className?: string; 'aria-label'?: string; placeholder?: string;
}) {
  const show = (n: number | null) => (n === null ? '' : String(Math.round(n * 1000) / 1000).replace('.', ','));
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      {...props}
      className={`field ${className}`}
      inputMode={integer ? 'numeric' : 'decimal'}
      value={draft ?? show(value)}
      onChange={(e) => {
        setDraft(e.target.value);
        let n = parse(e.target.value);
        if (n !== null && integer) n = Math.round(n);
        if (n !== null && max !== undefined) n = Math.min(n, max);
        onChange(n);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

const SEVERITY_STYLE: Record<Severity, string> = {
  mirna: 'bg-mist text-muted',
  stredni: 'bg-leaf text-forest',
  zavazna: 'bg-warn-soft text-warn',
};

export const SeverityTag = ({ severity }: { severity: Severity }) => (
  <span className={`rounded px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap ${SEVERITY_STYLE[severity]}`}>
    {SEVERITIES[severity]}
  </span>
);

export const PageHeader = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
    <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </div>
);
