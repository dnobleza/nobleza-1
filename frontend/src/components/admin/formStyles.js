// Shared by the Change status and Private notes panels.
import { focusRing } from '../landing/focusRing';

export const fieldClasses = `w-full rounded-xl border border-line bg-surface p-3 font-normal text-ink ${focusRing}`;

export const saveButtonClasses = `h-12 self-start rounded-full bg-primary px-6 font-bold text-white transition-colors duration-150 hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`;
