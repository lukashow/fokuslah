import { redirect } from 'next/navigation';
import { APP_ROUTES } from '@fokuslah/shared';

/**
 * App & website blocking lives in the distraction targets section: the
 * blocking settings render there (flag-gated) and this old URL redirects.
 */
export default function Page() {
  redirect(APP_ROUTES.SETTINGS_DISTRACTIONS);
}
