import { send } from './send.mjs';
await send('discord', (content) => JSON.stringify({ content, allowed_mentions: { parse: [] } }));
