import { mailpitOrigin } from './targets';

/** A read-only client for the local test mailbox. Use a unique recipient per test. */
export class MailpitClient {
  private readonly origin: string;

  constructor(origin?: string) {
    this.origin = mailpitOrigin(origin);
  }

  async messageIds(recipient: string): Promise<string[]> {
    const url = new URL('/api/v1/search', this.origin);
    url.searchParams.set('query', `to:${recipient}`);
    const response = await fetch(url, { redirect: 'error' });
    if (!response.ok) throw new Error(`Mailpit search failed (${response.status})`);
    const data: unknown = await response.json();
    if (
      !data ||
      typeof data !== 'object' ||
      !('messages' in data) ||
      !Array.isArray(data.messages)
    ) {
      throw new Error('Unexpected Mailpit search result');
    }
    return data.messages.map((message: unknown) => {
      if (
        message &&
        typeof message === 'object' &&
        'ID' in message &&
        typeof message.ID === 'string'
      ) {
        return message.ID;
      }
      throw new Error('Mailpit result missing message ID');
    });
  }

  async readRaw(id: string): Promise<string> {
    const response = await fetch(
      new URL(`/api/v1/message/${encodeURIComponent(id)}/raw`, this.origin),
      {
        redirect: 'error',
      },
    );
    if (!response.ok) throw new Error(`Mailpit read failed (${response.status})`);
    return response.text();
  }
}
