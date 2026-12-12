var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { InvalidLotTransitionError } from '@plastesoro/contracts';
/** Traduce errores de dominio y de PostgreSQL a respuestas HTTP claras. */
let ErrorsFilter = class ErrorsFilter {
    constructor() {
        this.log = new Logger('Errores');
    }
    catch(err, host) {
        const res = host.switchToHttp().getResponse();
        let status = HttpStatus.INTERNAL_SERVER_ERROR;
        let body = { statusCode: status, message: 'Error interno' };
        if (err instanceof HttpException) {
            status = err.getStatus();
            const r = err.getResponse();
            body = typeof r === 'string' ? { statusCode: status, message: r } : { statusCode: status, ...r };
        }
        else if (err instanceof InvalidLotTransitionError || err?.name === 'InvalidLotTransitionError') {
            status = HttpStatus.CONFLICT;
            body = { statusCode: status, message: err.message, from: err.from, to: err.to };
        }
        else if (err?.code === '23505') {
            status = HttpStatus.CONFLICT;
            body = { statusCode: status, message: 'Registro duplicado', detail: err.detail };
        }
        else if (err?.code === '23503') {
            status = HttpStatus.UNPROCESSABLE_ENTITY;
            body = { statusCode: status, message: 'Referencia inexistente', detail: err.detail };
        }
        else if (err?.code === '23514' || err?.code === '22P02' || err?.code === '42501') {
            status = err.code === '42501' ? HttpStatus.FORBIDDEN : HttpStatus.UNPROCESSABLE_ENTITY;
            body = { statusCode: status, message: err.message };
        }
        else {
            this.log.error(err?.stack ?? String(err));
        }
        res.status(status).json(body);
    }
};
ErrorsFilter = __decorate([
    Catch()
], ErrorsFilter);
export { ErrorsFilter };
//# sourceMappingURL=errors.filter.js.map