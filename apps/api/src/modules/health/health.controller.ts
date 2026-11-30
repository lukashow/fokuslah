import type { Health } from '@fokuslah/schemas';
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ZodResponse } from 'nestjs-zod';
import { Public } from '../../common/auth/public.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { HealthDto } from './dto/health.dto';
import { HealthService } from './health.service';

@ApiTags('Health')
@SkipThrottle({ default: true, global: true })
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Check process liveness', operationId: 'health_live' })
  @ZodResponse({ status: 200, type: HealthDto })
  live(): Health {
    return this.health.live();
  }

  @Get('ready')
  @Public()
  @ApiOperation({ summary: 'Check infrastructure readiness', operationId: 'health_ready' })
  @ZodResponse({ status: 200, type: HealthDto })
  @ApiErrors('INTERNAL_ERROR')
  ready(): Promise<Health> {
    return this.health.ready();
  }
}
