import { startDemoServer } from './server';

const server = await startDemoServer({ port: 4310 });
console.log(`Demo app: ${server.url}portal/inbox`);
