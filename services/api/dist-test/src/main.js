import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { createApp } from './bootstrap.js';
import { AppConfig } from './common/config.js';
const app = await createApp();
const config = app.get(AppConfig);
config.checkSecrets((m) => new Logger('API').warn(m));
await app.listen(config.port, '0.0.0.0');
new Logger('API').log(`Plastesoro API escuchando en :${config.port} (auth ${config.authEnabled ? 'activa' : 'desactivada'})`);
//# sourceMappingURL=main.js.map