import type { ExtensionCommand } from '@fokuslah/schemas';

interface Sender {
  id?: string;
  url?: string;
  documentId?: string;
  frameId?: number;
  tab?: { id?: number; incognito?: boolean };
}
export function senderPage(sender: Sender, runtimeId: string, extensionRoot: string) {
  if (sender.id !== runtimeId || (sender.frameId !== undefined && sender.frameId !== 0))
    return null;
  if (!sender.url) return null;
  let url: URL;
  try {
    url = new URL(sender.url);
  } catch {
    return null;
  }
  // origin is "null" for custom protocols in some URL implementations.
  if (url.protocol + '//' + url.host + '/' !== extensionRoot || url.username || url.password)
    return null;
  if (url.pathname === '/blocked.html' && sender.tab?.id !== undefined) return 'blocked';
  if (url.search || url.hash) return null;
  if (url.pathname === '/popup.html') return 'popup';
  return url.pathname === '/options.html' ? 'options' : null;
}
export function permits(page: ReturnType<typeof senderPage>, command: ExtensionCommand) {
  switch (page) {
    case 'blocked':
      return (
        command.type === 'BLOCKED_VIEW' ||
        command.type === 'UNLOCK' ||
        (command.type === 'OPEN_WEB' && command.destination === 'focus')
      );
    case 'popup':
      return ['SNAPSHOT', 'LOGIN', 'LOGOUT', 'OPEN_OPTIONS', 'OPEN_WEB'].includes(command.type);
    case 'options':
      return (
        ['SNAPSHOT', 'PREFERENCE', 'PRIVATE_SITES', 'PRIVATE_SITES_READ'].includes(command.type) ||
        (command.type === 'OPEN_WEB' && command.destination === 'enforcement')
      );
    default:
      return false;
  }
}
