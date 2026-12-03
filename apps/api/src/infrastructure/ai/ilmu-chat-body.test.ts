import { describe, expect, it } from 'vitest';
import { ilmuChatBody } from './ilmu-chat-body';

describe('ILMU structured chat envelope', () => {
  it('removes only vendor envelope fields, not similarly named user content or schema fields', () => {
    const schema = { type: 'object', properties: { strict: { type: 'boolean' } } };
    const messages = [{ content: 'store, strict and "strict":true are user data' }];
    const envelope = { type: 'json_schema', json_schema: { name: 'screen', schema } };
    const body = JSON.stringify({
      model: 'vision',
      messages,
      store: false,
      response_format: { ...envelope, json_schema: { ...envelope.json_schema, strict: true } },
    });
    expect(JSON.parse(ilmuChatBody(body))).toEqual({
      model: 'vision',
      messages,
      response_format: envelope,
    });
  });
  it('sets reasoning_effort=low for ILMU GLM models so they do not default to max thinking', () => {
    const schema = { type: 'object', properties: { relevance: { type: 'string' } } };
    const envelope = { type: 'json_schema', json_schema: { name: 'screen', schema } };
    const body = JSON.stringify({
      model: 'ilmu-glm-5.3-flash',
      messages: [],
      store: false,
      response_format: { ...envelope, json_schema: { ...envelope.json_schema, strict: true } },
    });
    expect(JSON.parse(ilmuChatBody(body))).toEqual({
      model: 'ilmu-glm-5.3-flash',
      messages: [],
      reasoning_effort: 'low',
      response_format: envelope,
    });
  });
  it.each([undefined, '{}', '{"response_format":{"type":"text"}}'])(
    'rejects unexpected SDK envelopes before network dispatch (%#)',
    (body) => {
      expect(() => ilmuChatBody(body)).toThrow('Unsupported screen classification request');
    },
  );
});
