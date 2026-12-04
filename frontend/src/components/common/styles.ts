/** Shared style helpers (kept out of component files so fast refresh works). */

export const selectChevron =
  "appearance-none bg-no-repeat bg-[length:14px] bg-[position:right_10px_center] pr-8 " +
  "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]"

export function levelTone(pct: number, warn = 70, danger = 90): 'green' | 'yellow' | 'red' {
  return pct >= danger ? 'red' : pct >= warn ? 'yellow' : 'green'
}
