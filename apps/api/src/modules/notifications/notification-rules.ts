import {
  NOTIFICATION_TYPE_DEFINITIONS,
  type NotificationChannel,
  type NotificationType,
} from '@fokuslah/shared';
import {
  DEFAULT_PREFERENCES,
  type NotificationParams,
  type UserPreferences,
} from '@fokuslah/schemas';

type NotificationSettings = UserPreferences['notificationSettings'];
type ChannelToggles = Partial<Record<NotificationChannel, boolean>>;

/** §4 defaults only list normal types; critical types ignore toggles entirely. */
const DEFAULT_TOGGLES: Partial<Record<NotificationType, ChannelToggles>> = DEFAULT_PREFERENCES
  .notificationSettings.types as Partial<Record<NotificationType, ChannelToggles>>;

function defaultToggles(type: NotificationType): ChannelToggles {
  return DEFAULT_TOGGLES[type] ?? {};
}

/**
 * NR-05: critical types cannot be disabled and keep every catalog channel;
 * normal types deliver only the channels the user left enabled. Missing keys —
 * a partially written settings object (business/notifications.md §4) — fall
 * back to the stored defaults instead of silently disabling the type.
 */
export function resolveChannels(
  type: NotificationType,
  settings: NotificationSettings,
): NotificationChannel[] {
  const definition = NOTIFICATION_TYPE_DEFINITIONS[type];
  if (definition.critical) return [...definition.defaultChannels];
  const toggles = { ...defaultToggles(type), ...settings.types[type] };
  return definition.defaultChannels.filter((channel) => toggles[channel] === true);
}

/**
 * Replaces `{param}` placeholders. Returns null when a placeholder has no value,
 * so a dedupe key or link is never built from a half-filled template (NR-02, NR-06).
 */
export function interpolate(template: string, params: NotificationParams): string | null {
  let complete = true;
  const rendered = template.replaceAll(/\{(\w+)\}/g, (_match, key: string) => {
    const value = params[key];
    if (value === undefined) {
      complete = false;
      return '';
    }
    return String(value);
  });
  return complete ? rendered : null;
}

/** NR-02: catalog dedupe template filled from params; none when the type has no key. */
export function dedupeKeyFor(type: NotificationType, params: NotificationParams): string | null {
  const template = NOTIFICATION_TYPE_DEFINITIONS[type].dedupeKey;
  return template === null ? null : interpolate(template, params);
}

/** Deep-link path from the catalog (client prefixes the locale); null if incomplete. */
export function deepLinkFor(type: NotificationType, params: NotificationParams): string | null {
  return interpolate(NOTIFICATION_TYPE_DEFINITIONS[type].deepLink, params);
}
