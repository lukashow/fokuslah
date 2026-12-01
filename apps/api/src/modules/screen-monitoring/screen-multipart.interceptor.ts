import { Injectable, type CallHandler, type ExecutionContext } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SCREEN_MAX_BYTES } from '@fokuslah/shared';
import { finalize } from 'rxjs';
import type { Request } from 'express';
import { AppException } from '../../common/errors/app.exception';
import type { ScreenFile } from './screen-image';

export type ScreenRequest = Request & { file?: ScreenFile };
/** Multer's documented default (no dest/storage) is memoryStorage. No tmp path or global
 * multipart middleware. Limit each text field before parsing even unknown multipart keys. */
@Injectable()
export class ScreenMultipartInterceptor extends FileInterceptor('image', {
  limits: {
    fileSize: SCREEN_MAX_BYTES + 1,
    files: 1,
    fields: 2,
    parts: 4,
    fieldSize: 128,
    fieldNameSize: 32,
  },
  fileFilter: (_req, file, cb) =>
    file.mimetype === 'image/jpeg'
      ? cb(null, true)
      : cb(new AppException('SCREEN_IMAGE_INVALID'), false),
}) {
  override async intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest<ScreenRequest>();
    const release = () => {
      req.file?.buffer.fill(0);
      delete req.file;
      req.body = undefined;
    };
    try {
      const result = await super.intercept(ctx, next);
      return result.pipe(finalize(release));
    } catch {
      release();
      throw new AppException('SCREEN_IMAGE_INVALID');
    }
  }
}
