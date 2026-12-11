import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { InvalidLotTransitionError } from '@plastesoro/contracts';

/** Traduce errores de dominio y de PostgreSQL a respuestas HTTP claras. */
@Catch()
export class ErrorsFilter implements ExceptionFilter {
  private readonly log = new Logger('Errores');

  catch(err: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: any = { statusCode: status, message: 'Error interno' };

    if (err instanceof HttpException) {
      status = err.getStatus();
      const r = err.getResponse();
      body = typeof r === 'string' ? { statusCode: status, message: r } : { statusCode: status, ...(r as object) };
    } else if (err instanceof InvalidLotTransitionError || err?.name === 'InvalidLotTransitionError') {
      status = HttpStatus.CONFLICT;
      body = { statusCode: status, message: err.message, from: err.from, to: err.to };
    } else if (err?.code === '23505') {
      status = HttpStatus.CONFLICT;
      body = { statusCode: status, message: 'Registro duplicado', detail: err.detail };
    } else if (err?.code === '23503') {
      status = HttpStatus.UNPROCESSABLE_ENTITY;
      body = { statusCode: status, message: 'Referencia inexistente', detail: err.detail };
    } else if (err?.code === '23514' || err?.code === '22P02' || err?.code === '42501') {
      status = err.code === '42501' ? HttpStatus.FORBIDDEN : HttpStatus.UNPROCESSABLE_ENTITY;
      body = { statusCode: status, message: err.message };
    } else {
      this.log.error(err?.stack ?? String(err));
    }
    res.status(status).json(body);
  }
}
