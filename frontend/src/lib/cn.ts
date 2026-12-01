import { clsx, type ClassValue } from 'clsx';

/** Junta classes condicionalmente: cn('p-4', ativo && 'bg-sky-500'). */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
