import React from 'react';
import { cn } from '../../utils/format';

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6',
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </div>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  icon,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent';
}) {
  const iconToneMap = {
    neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    success: 'bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/60 dark:text-emerald-400',
    warning: 'bg-amber-50 text-[#D97706] dark:bg-amber-950/60 dark:text-amber-400',
    danger: 'bg-red-50 text-[#DC2626] dark:bg-red-950/60 dark:text-red-400',
    accent: 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400',
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {label}
          </p>
          <p className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums tracking-tight">
            {value}
          </p>
        </div>
        <div
          className={cn(
            'w-9 h-9 rounded-md flex items-center justify-center shrink-0',
            iconToneMap[tone]
          )}
        >
          {icon}
        </div>
      </div>
      {subtext && (
        <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 truncate">
          {subtext}
        </p>
      )}
    </div>
  );
}
