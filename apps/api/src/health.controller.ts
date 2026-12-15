import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from './prisma/prisma.service';

@ApiTags('Health')
@Controller('api/v1/health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      success: true,
      data: {
        status: 'ok',
        prepaidOnly: true,
        singleSeller: true,
        timestamp: new Date().toISOString(),
      },
    };
  }
}
