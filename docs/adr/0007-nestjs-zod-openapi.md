# ADR 0007: nestjs-zod as the Zod ↔ NestJS ↔ OpenAPI Bridge

## Context

ADR 0004 makes Zod the universal validation library and ADR 0002 requires NestJS to generate the OpenAPI document. Without a bridge, request/response classes must be hand-written with `@ApiProperty` and drift from the Zod schemas (the scaffold's `LoginDto` already duplicates `LoginSchema`).

## Decision

Use `nestjs-zod` (v5, with Zod 4). DTO classes are created with `createZodDto(Schema)` from schemas in `packages/schemas`; `ZodValidationPipe` validates requests globally; `ZodSerializerInterceptor` + `@ZodSerializerDto` serialize and strip responses; `cleanupOpenApiDoc` post-processes the generated document.

## Consequences

- One definition per shape; OpenAPI, runtime validation, and TypeScript types cannot drift.
- `class-validator`, `class-transformer` and hand-written `@ApiProperty` DTOs are forbidden.
- Zod is upgraded from v3 to v4 in Milestone M0.

## Alternatives Considered

- **@asteasolutions/zod-to-openapi:** Works, but requires a manual registry and more wiring with Nest controllers.
- **Hand-written class DTOs:** Duplication and drift risk; rejected.
