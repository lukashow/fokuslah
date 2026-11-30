import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';

export const PUBLIC_ROUTE = Symbol('PUBLIC_ROUTE');

/** Explicitly opt out of both the runtime guard and OpenAPI's global bearer requirement. */
export function Public(): MethodDecorator {
  // Explicit undefined keeps ApiOperation's default empty summary from replacing the handler's.
  return applyDecorators(
    SetMetadata(PUBLIC_ROUTE, true),
    ApiOperation({ summary: undefined, security: [] }),
  );
}
