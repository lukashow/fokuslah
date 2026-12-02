// Boot the built app using its real guards and transports, but bind ONLY to loopback.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const api = createRequire(resolve(process.cwd(), 'package.json'));
api('reflect-metadata');
const { NestFactory } = api('@nestjs/core');
const { AppModule } = api('./dist/app.module.js');
const { configureHttp } = api('./dist/http.js');

async function start() {
  const app = await NestFactory.create(AppModule, { logger: false });
  configureHttp(app);
  await app.listen(4373, '127.0.0.1');
}
void start().catch(() => {
  process.exitCode = 1;
});
