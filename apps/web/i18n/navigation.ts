import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

// Typed navigation helpers aware of the locale prefix (next-intl standard export).
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
