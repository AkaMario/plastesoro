import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export { z };

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data ?? {});
  if (!r.success) {
    throw new BadRequestException({
      message: 'Datos inválidos',
      issues: r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  return r.data;
}

export const uuid = z.uuid();
export const lat = z.coerce.number().min(-90).max(90);
export const lng = z.coerce.number().min(-180).max(180);
export const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Formato YYYY-MM');
export const polymer = z.enum(['PET', 'HDPE', 'PP', 'LDPE', 'OTRO']);

/** Periodo YYYY-MM en hora de Colombia (UTC−5, sin horario de verano). */
export function currentPeriod(d = new Date()): string {
  const co = new Date(d.getTime() - 5 * 3600 * 1000);
  return `${co.getUTCFullYear()}-${String(co.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function previousPeriod(d = new Date()): string {
  const [y, m] = currentPeriod(d).split('-').map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 15));
  return `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Expresión SQL del periodo de una columna timestamptz en hora de Colombia. */
export const sqlPeriod = (col: string) => `to_char(${col} at time zone 'America/Bogota', 'YYYY-MM')`;
