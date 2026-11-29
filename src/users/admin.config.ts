import 'dotenv/config';
import * as env from 'env-var';

const values = env.get('ADMIN_USER_IDS').default('').asString()
  .split(',').map((value) => value.trim()).filter(Boolean);
if (values.some((value) => !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))) {
  throw new Error('ADMIN_USER_IDS debe contener IDs enteros positivos separados por comas.');
}

// Solo IDs elegidos en el servidor; el registro público no asigna administradores.
export const adminConfig = { userIds: [...new Set(values.map(Number))] };
