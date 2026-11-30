import { applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { ErrorResponseSchema } from '@fokuslah/schemas';
import { ERROR_CODES, type ErrorCode } from '@fokuslah/shared';
import { createZodDto } from 'nestjs-zod';

export class ErrorResponse extends createZodDto(ErrorResponseSchema) {}

export function ApiErrors(...codes: ErrorCode[]) {
  const groups = new Map<number, ErrorCode[]>();
  for (const code of new Set(codes)) {
    const { status } = ERROR_CODES[code];
    groups.set(status, [...(groups.get(status) ?? []), code]);
  }
  return applyDecorators(
    ApiExtraModels(ErrorResponse),
    ...Array.from(groups, ([status, group]) =>
      ApiResponse({
        status,
        description: group.join(', '),
        schema: { $ref: getSchemaPath(ErrorResponse) },
      }),
    ),
  );
}
