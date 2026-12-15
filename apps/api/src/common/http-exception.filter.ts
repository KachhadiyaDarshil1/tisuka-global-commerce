import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';

@Catch()
export class StructuredExceptionFilter implements ExceptionFilter {
  constructor(private readonly prisma?: PrismaService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { requestId?: string }>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[] = 'Internal server error';
    let errorCode = 'INTERNAL_ERROR';

    if (exception instanceof HttpException) {
      const resp = exception.getResponse();
      if (typeof resp === 'string') {
        message = resp;
      } else if (typeof resp === 'object' && resp !== null) {
        const obj = resp as Record<string, any>;
        message = obj.message || exception.message;
        errorCode = obj.error || exception.name;
      }
    } else if (exception instanceof Error) {
      message =
        process.env.NODE_ENV === 'production' ? 'Internal server error' : exception.message;
    }

    if (status >= 500) {
      console.error(`[${req.requestId || 'no-req-id'}] ${req.method} ${req.originalUrl}`, exception);
      const rawMessage = exception instanceof Error ? exception.message : String(message);
      this.prisma?.systemLog
        .create({
          data: {
            level: 'ERROR',
            module: 'HTTP_API',
            message: rawMessage.slice(0, 500),
            context: {
              requestId: req.requestId || null,
              method: req.method,
              path: req.originalUrl,
              statusCode: status,
              errorCode,
            },
          },
        })
        .catch(() => undefined);
    }

    res.status(status).json({
      success: false,
      statusCode: status,
      errorCode,
      message,
      requestId: req.requestId || null,
      path: req.originalUrl,
      timestamp: new Date().toISOString(),
    });
  }
}
