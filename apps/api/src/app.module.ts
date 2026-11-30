import { Module } from '@nestjs/common';
import { ApiConfigModule } from './config/env.module';
import { Clock } from './common/clock/clock';

@Module({ imports: [ApiConfigModule], providers: [Clock] })
export class AppModule {}
