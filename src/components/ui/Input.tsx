import React from 'react';
import { cn } from '../../utils/format';

interface BaseFieldProps {
  label?: string;
  error?: string;
  helperText?: string;
  required?: boolean;
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> &
  BaseFieldProps & {
    leftIcon?: React.ReactNode;
    rightElement?: React.ReactNode;
  };

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      required,
      leftIcon,
      rightElement,
      className,
      id,
      ...props
    },
    ref
  ) => {
    const fieldId = id || props.name;
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={fieldId}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            {label}
            {required && <span className="text-red-600 ml-0.5">*</span>}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="absolute left-3 text-slate-400 pointer-events-none">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={fieldId}
            className={cn(
              'w-full h-10 bg-white dark:bg-slate-950 border rounded-md text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 disabled:bg-slate-50 dark:disabled:bg-slate-900 disabled:text-slate-500',
              leftIcon ? 'pl-9' : 'pl-3',
              rightElement ? 'pr-10' : 'pr-3',
              error
                ? 'border-red-500 focus-visible:border-red-500'
                : 'border-slate-200 dark:border-slate-700 focus-visible:border-[#2563EB]',
              className
            )}
            {...props}
          />
          {rightElement && (
            <div className="absolute right-2.5 flex items-center">
              {rightElement}
            </div>
          )}
        </div>
        {error ? (
          <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>
        ) : helperText ? (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);
Input.displayName = 'Input';

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & BaseFieldProps;

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, helperText, required, className, id, children, ...props }, ref) => {
    const fieldId = id || props.name;
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={fieldId}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            {label}
            {required && <span className="text-red-600 ml-0.5">*</span>}
          </label>
        )}
        <select
          ref={ref}
          id={fieldId}
          className={cn(
            'w-full h-10 px-3 bg-white dark:bg-slate-950 border rounded-md text-sm text-slate-900 dark:text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 disabled:bg-slate-50 dark:disabled:bg-slate-900',
            error
              ? 'border-red-500'
              : 'border-slate-200 dark:border-slate-700 focus-visible:border-[#2563EB]',
            className
          )}
          {...props}
        >
          {children}
        </select>
        {error ? (
          <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>
        ) : helperText ? (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);
Select.displayName = 'Select';

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> &
  BaseFieldProps;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, helperText, required, className, id, ...props }, ref) => {
    const fieldId = id || props.name;
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={fieldId}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            {label}
            {required && <span className="text-red-600 ml-0.5">*</span>}
          </label>
        )}
        <textarea
          ref={ref}
          id={fieldId}
          className={cn(
            'w-full p-3 bg-white dark:bg-slate-950 border rounded-md text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30',
            error
              ? 'border-red-500'
              : 'border-slate-200 dark:border-slate-700 focus-visible:border-[#2563EB]',
            className
          )}
          {...props}
        />
        {error ? (
          <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>
        ) : helperText ? (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);
Textarea.displayName = 'Textarea';
