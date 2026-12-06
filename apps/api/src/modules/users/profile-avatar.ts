import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Injectable,
  Put,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { createZodDto } from 'nestjs-zod';
import { crc32, deflateSync } from 'node:zlib';
import { and, eq } from 'drizzle-orm';
import { type Database, users } from '@fokuslah/db';
import { PROFILE_AVATAR_EDGE } from '@fokuslah/shared';
import { ProfileAvatarMultipartSchema } from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { DB } from '../../infrastructure/database/database.module';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';

class ProfileAvatarMultipartDto extends createZodDto(ProfileAvatarMultipartSchema) {}

const edge = PROFILE_AVATAR_EDGE;
const bytes = edge * edge * 4;
const mime = 'image/png';

function chunk(name: string, payload: Buffer) {
  const body = Buffer.concat([Buffer.from(name, 'ascii'), payload]);
  const header = Buffer.alloc(4);
  const checksum = Buffer.alloc(4);
  header.writeUInt32BE(payload.length);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([header, body, checksum]);
}

export function encodeAvatar(pixels: Buffer) {
  if (pixels.length !== bytes) throw new AppException('VALIDATION_FAILED');
  const header = Buffer.alloc(13);
  header.writeUInt32BE(edge);
  header.writeUInt32BE(edge, 4);
  header[8] = 8;
  header[9] = 6; // RGBA
  const scanlines = Buffer.alloc(bytes + edge);
  for (let row = 0; row < edge; row++) {
    pixels.copy(scanlines, row * (edge * 4 + 1) + 1, row * edge * 4, (row + 1) * edge * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(scanlines)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

@Injectable()
export class ProfileAvatarService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly storage: StorageService,
    private readonly realtime: RealtimeEmitter,
  ) {}

  async read(userId: string) {
    const [row] = await this.db
      .select({ id: users.profileAvatarId })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!row?.id) throw new AppException('NOT_FOUND');
    const { meta, data } = await this.storage.get(row.id, userId);
    if (meta.purpose !== 'PROFILE_AVATAR' || meta.mimeType !== mime)
      throw new AppException('NOT_FOUND');
    return data;
  }

  async write(userId: string, pixels: Buffer) {
    const file = await this.storage.put(userId, 'PROFILE_AVATAR', mime, encodeAvatar(pixels));
    try {
      await this.replace(userId, file.id);
    } catch (error) {
      await this.storage.delete(file.id, userId).catch(() => undefined);
      throw error;
    }
  }

  async remove(userId: string) {
    await this.replace(userId, null);
  }

  private async replace(userId: string, next: string | null) {
    const prior = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ id: users.profileAvatarId })
        .from(users)
        .where(and(eq(users.id, userId), eq(users.status, 'ACTIVE')))
        .for('update')
        .limit(1);
      if (!row) throw new AppException('FORBIDDEN');
      await tx.update(users).set({ profileAvatarId: next }).where(eq(users.id, userId));
      return row.id;
    });
    if (prior) await this.storage.delete(prior, userId).catch(() => undefined);
    this.realtime.toUser(userId, 'user:updated', { changed: ['profile'] });
  }
}

@ApiTags('Users')
@Controller('users/me/avatar')
export class ProfileAvatarController {
  constructor(private readonly avatars: ProfileAvatarService) {}

  @Get()
  @ClientTypes('WEB')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Read my private profile picture', operationId: 'users_readAvatar' })
  @ApiResponse({
    status: 200,
    content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiErrors('NOT_FOUND')
  async read(@CurrentUser() user: User) {
    return new StreamableFile(await this.avatars.read(user.id), { type: mime });
  }

  @Put()
  @ClientTypes('WEB')
  @HttpCode(204)
  @ApiOperation({ summary: 'Replace my private profile picture', operationId: 'users_writeAvatar' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    type: ProfileAvatarMultipartDto,
    encoding: { pixels: { contentType: 'application/octet-stream' } },
  })
  @ApiErrors('VALIDATION_FAILED', 'PAYLOAD_TOO_LARGE', 'FORBIDDEN')
  @UseInterceptors(
    FileInterceptor('pixels', { limits: { files: 1, fields: 0, parts: 2, fileSize: bytes + 1 } }),
  )
  async write(
    @CurrentUser() user: User,
    @UploadedFile() file?: { buffer: Buffer; mimetype: string },
  ) {
    try {
      if (!file || file.mimetype !== 'application/octet-stream')
        throw new AppException('VALIDATION_FAILED');
      await this.avatars.write(user.id, file.buffer);
    } finally {
      file?.buffer.fill(0);
    }
  }

  @Delete()
  @ClientTypes('WEB')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove my private profile picture', operationId: 'users_removeAvatar' })
  @ApiErrors('FORBIDDEN')
  async remove(@CurrentUser() user: User) {
    await this.avatars.remove(user.id);
  }
}
