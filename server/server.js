/* Свой сигнальный сервер PeerJS. Он только знакомит браузеры друг с другом, сами игры через него не идут. */
const { PeerServer } = require('peer');

const port = Number(process.env.PORT) || 9000;
const path = process.env.PEER_PATH || '/';
const origin = process.env.ALLOW_ORIGIN || true; // например https://danmep1.github.io

PeerServer(
  {
    port,
    host: process.env.HOST || '0.0.0.0',
    path,
    proxied: true,          // за nginx, Caddy или хостингом с https
    allow_discovery: false, // список подключённых не раскрываем
    corsOptions: { origin },
    key: process.env.PEER_KEY || 'peerjs',
  },
  () => console.log('PeerJS сервер запущен на порту ' + port + ', путь ' + path)
);
