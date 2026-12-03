import { Controller, Get } from '@nestjs/common';
import { envs } from './config/envs';

@Controller()
export class AppController {
  @Get()
  status() {
    return { service: 'AguaFix API', status: 'ok', version: envs.appVersion, message: 'AguaFix III en produccion' };
  }
}
