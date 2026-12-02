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
  if (!page) return false;
  if (command.type === 'PRIVATE_SITES' || command.type === 'PRIVATE_SITES_READ')
    return page === 'options';
  if (command.type === 'SESSION') return page === 'popup';
  if (page === 'blocked')
    return (
      command.type === 'BLOCKED_VIEW' ||
      command.type === 'UNLOCK' ||
      (command.type === 'OPEN_WEB' && command.destination === 'focus')
    );
  return command.type !== 'BLOCKED_VIEW';
}
