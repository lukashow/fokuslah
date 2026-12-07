function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The pinned chat adapter adds json_schema.strict even without providerOptions.
// Only change the SDK envelope, never user text, image data or the schema itself.
export function ilmuChatBody(body: unknown, effort: 'low' | 'high' = 'low'): string {
  if (typeof body === 'string') {
    const request: unknown = JSON.parse(body);
    if (record(request) && record(request.response_format)) {
      const format = request.response_format;
      if (
        format.type === 'json_schema' &&
        record(format.json_schema) &&
        record(format.json_schema.schema)
      ) {
        delete format.json_schema.strict;
        delete request.store;
        if (typeof request.model === 'string' && request.model.startsWith('ilmu-glm-')) {
          request.reasoning_effort = effort;
        }
        return JSON.stringify(request);
      }
    }
  }
  // Fail before dispatch if a future SDK changes the expected envelope.
  throw new Error('Unsupported screen classification request');
}
