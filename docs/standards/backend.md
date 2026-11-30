# Backend Engineering Standards (NestJS)

> Applies to `apps/api`. Architecture context: [architecture/api.md](../architecture/api.md). Keywords MUST / MUST NOT / SHOULD are normative.

## 1. Module Rules

1. One module per domain key in `src/modules/<key>/` (list: [features/README.md](../features/README.md)). Infrastructure lives in `src/infrastructure/`.
2. Layering inside a module: **Controller → Service → Repository → Drizzle**. Controllers MUST NOT import repositories or `db`. Services MUST NOT import Express/Nest HTTP types (`Request`, `Response`).
3. A module exports only its service(s). Other modules call the exported service, never another module's repository.
4. Circular module imports are forbidden. If two modules need each other, extract the shared piece or use domain events (`EventEmitter2` from `@nestjs/event-emitter`, events named `<domain>.<past-tense>` e.g. `focus-session.ended`).
5. Cross-module side effects after a state change (stats, goals, notifications, enforcement recompute, achievements) MUST be triggered via domain events emitted **after** the transaction commits.

## 2. Controllers

- Thin: parse DTO → call one service method → return result.
- Every handler declares: HTTP decorator, `@ApiOperation({ summary, operationId })`, `@ZodSerializerDto(ResponseDto)` (or `@HttpCode(204)` for no content), error responses via the `@ApiErrors('CODE_A', 'CODE_B')` helper (generates OpenAPI error responses from the catalog).
- `operationId` = `<domainKeyCamel>_<action>` (e.g. `focusSessions_pause`); it becomes the SDK method name for Kotlin.
- Auth is global; public endpoints MUST use `@Public()`. Admin endpoints MUST use `@Roles('ADMIN')`.
- Never use `@Res()` except for file streaming (`StreamableFile` preferred).

## 3. Services

- Contain all business rules. Rule implementations reference BR IDs in a brief comment only when non-obvious.
- Use the injected `Clock` (`this.clock.now()`), never `new Date()`/`Date.now()` directly — required for deterministic tests.
- Throw `AppException(ERROR_CODES.X, details?)`; never throw raw `HttpException` subclasses or return error objects.
- Use pure functions from `@fokuslah/shared/domain` for shared logic (metrics, session machine, enforcement state, streaks). Do not reimplement them.
- Multi-step writes use `this.db.transaction(async (tx) => …)` and pass `tx` to repositories.

## 4. Repositories

- All Drizzle access lives in repositories. Every query on owned data includes `eq(table.userId, userId)` (permissions.md §3) — repository method signatures take `userId` as the first parameter.
- Return plain typed objects (`InferSelectModel`), never Drizzle query builders.
- No raw SQL strings except via Drizzle `sql` template with bound parameters; `sql.raw` is forbidden.

## 5. DTOs & Validation

```ts
// modules/tasks/dto/create-task.dto.ts
import { createZodDto } from 'nestjs-zod';
import { CreateTaskSchema, TaskSchema } from '@fokuslah/schemas';
export class CreateTaskDto extends createZodDto(CreateTaskSchema) {}
export class TaskDto extends createZodDto(TaskSchema) {}
```

- Schemas MUST come from `@fokuslah/schemas`. Defining Zod schemas inside `apps/api` is allowed only for API-internal shapes never exposed to clients (e.g. job payloads), placed in `modules/<key>/<key>.internal-schemas.ts`.
- `class-validator` / `class-transformer` MUST NOT be used.
- Hand-written `@ApiProperty` classes MUST NOT be used (the scaffold `LoginDto`/`UpdateUserDto` are replaced).

## 6. Recipe — Add an Endpoint

1. Confirm the endpoint is specified in the feature spec (method, path, schemas, errors). If not, update the spec first (or ask).
2. Add/extend schemas in `packages/schemas/src/<key>/` and export from the package index.
3. Add new error codes to `packages/shared/src/constants/error-codes.ts`.
4. Create DTOs in `modules/<key>/dto/`.
5. Implement repository method(s) → service method → controller handler with decorators (§2).
6. Write unit tests for the service (`modules/<key>/tests/<key>.service.test.ts`) and an e2e test in `apps/api/tests/<key>.e2e.ts` covering success, validation error, ownership (404 for another user's resource), and each domain error.
7. Run `pnpm generate` and commit regenerated `openapi.json` + TS SDK types.
8. Run verification (AGENTS.md commands) and update docs if behavior changed.

### Controller template

```ts
@ApiTags('Tasks')
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Post()
  @ApiOperation({ summary: 'Create a task', operationId: 'tasks_create' })
  @ZodSerializerDto(TaskDto)
  @ApiErrors('TASK_LIMIT')
  create(@CurrentUser() user: CurrentUser, @Body() body: CreateTaskDto): Promise<Task> {
    return this.tasks.create(user.id, body);
  }
}
```

## 7. Realtime

- Feature modules emit via `RealtimeEmitter` (typed with `@fokuslah/contracts`). Inbound socket handlers live in the owning module as `@SubscribeMessage` handlers registered on the shared gateway through a `RealtimeHandler` interface, validated by the event's Zod schema.
- Emits happen after commit (domain events), never inside transactions.

## 8. Jobs

- Processors live in `modules/<key>/jobs/<name>.processor.ts` using `@nestjs/bullmq` `@Processor(QUEUE)`; job names and payload schemas are typed; payloads contain ids only (no PII, no content).
- Jobs MUST be idempotent and safe to retry.

## 9. Configuration

- Read env only through `src/config/env.ts` (Zod schema, parsed once at startup; fail fast). Inject typed config; never read `process.env` elsewhere.
- No default secrets in code (the scaffold's fallback secrets are removed).

## 10. Style

- Async/await only; no floating promises (`@typescript-eslint/no-floating-promises`).
- No `any`; no non-null assertions (`!`) except in tests; no `@ts-ignore` (use `@ts-expect-error` with reason only in tests).
- Max function length guideline 60 lines; split otherwise.
- Imports: workspace packages by name (`@fokuslah/schemas`), app-internal via path aliases `@/common/*`, `@/infrastructure/*`, `@/modules/*` (tsconfig `paths` with `baseUrl: src`).
