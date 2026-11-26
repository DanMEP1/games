/* Настройки сайта. Этот файл публичный: он лежит в репозитории рядом с остальными.
 *
 * ADMIN_HASH - SHA-256 пароля админки (admin.html). Сам пароль здесь не хранится.
 * Сменить пароль:  printf '%s' 'новый-пароль' | sha256sum
 * и вставить результат ниже. Пустая строка выключает админку.
 *
 * PEER_PREFIX - префикс кодов столов в публичном брокере PeerJS. Поменяйте на своё слово,
 * чтобы ваши столы не пересекались с чужими копиями сайта.
 *
 * PEER_OPTIONS - свой брокер или TURN-сервер, если у игроков не соединяется (корпоративные сети).
 * Пример: { host: 'peer.example.com', port: 443, secure: true,
 *           config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' },
 *                                  { urls: 'turn:turn.example.com', username: 'u', credential: 'p' }] } }
 */
window.CONFIG = {
  ADMIN_HASH: ' 5ea6ee506081fb3e762d2115b36939590a8e440ea4857c004a91125a7b2bc673',
  PEER_PREFIX: 'igrovoy-stol-',
  PEER_OPTIONS: {},
};
