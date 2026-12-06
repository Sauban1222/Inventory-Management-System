import React from 'react';
import { AlertCircle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { cn } from '../../utils/format';

export type SemanticTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

const toneStyles: Record<
  SemanticTone,
  { text: string; icon: React.ReactNode }
> = {
  success: {
    text: 'text-[#16A34A] dark:text-emerald-400',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  warning: {
    text: 'text-[#D97706] dark:text-amber-400',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
  danger: {
    text: 'text-[#DC2626] dark:text-red-400',
    icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  info: {
    text: 'text-[#2563EB] dark:text-blue-400',
    icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  neutral: {
    text: 'text-slate-600 dark:text-slate-400',
    icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
  },
};

export function StatusIndicator({
  tone,
  label,
  className,
}: {
  tone: SemanticTone;
  label: string;
  className?: string;
}) {
  const style = toneStyles[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0',
        style.text,
        className
      )}
    >
      {style.icon}
      <span>{label}</span>
    </span>
  );
}
