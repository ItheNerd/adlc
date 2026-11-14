import { send } from './send.mjs';
await send('slack', (text) => JSON.stringify({ text }));
