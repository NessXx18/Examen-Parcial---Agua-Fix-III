import 'dotenv/config';
import * as env from 'env-var';

const secret = env.get('JWT_SECRET').required().asString();
if (Buffer.byteLength(secret, 'utf8') < 32) {
  throw new Error('JWT_SECRET debe contener al menos 32 bytes; genera una clave aleatoria privada.');
}
const expiresIn = env.get('JWT_EXPIRES_IN_SECONDS').default('900').asIntPositive();
if (!Number.isSafeInteger(expiresIn) || expiresIn <= 0) {
  throw new Error('JWT_EXPIRES_IN_SECONDS debe ser un entero mayor que cero.');
}

export const authConfig = {
  secret,
  expiresIn,
  issuer: 'aguafix-api',
  audience: 'aguafix-front',
};
