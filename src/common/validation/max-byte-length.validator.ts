import { ValidateBy } from 'class-validator';

export function MaxByteLength(maxBytes: number) {
  return ValidateBy({
    name: 'maxByteLength',
    constraints: [maxBytes],
    validator: {
      validate: (value: unknown) => typeof value === 'string'
        && Buffer.byteLength(value, 'utf8') <= maxBytes,
      defaultMessage: () => `$property no debe superar ${maxBytes} bytes UTF-8`,
    },
  });
}
