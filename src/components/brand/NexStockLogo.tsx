import { cn } from '../../utils/format';

export function NexStockLogo({
  collapsed = false,
  inverted = false,
  className,
}: {
  collapsed?: boolean;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect
          width="32"
          height="32"
          rx="7"
          fill={inverted ? '#2563EB' : '#14213D'}
        />
        <path
          d="M16 7L24 11.5V20.5L16 25L8 20.5V11.5L16 7Z"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M16 16L24 11.5M16 16V25M16 16L8 11.5"
          stroke={inverted ? '#DBEAFE' : '#60A5FA'}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
      {!collapsed && (
        <span
          className={cn(
            'text-lg font-bold tracking-tight whitespace-nowrap',
            inverted ? 'text-white' : 'text-[#14213D] dark:text-white'
          )}
        >
          NexStock
        </span>
      )}
    </div>
  );
}
