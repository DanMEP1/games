# Свой сервер для игры без VPN

Сайт соединяет двух игроков напрямую (WebRTC). Чтобы они нашли друг друга, нужен «сигнальный» сервер, а если у кого-то строгий роутер или мобильный интернет, то ещё TURN-сервер. По умолчанию сайт использует бесплатные зарубежные серверы, и в России они могут не открываться без VPN. Решение: поднять свои серверы на любом сервере (VPS), который доступен из России. Подойдёт самый дешёвый.

## 1. Сервер
Нужны VPS с Ubuntu, домен (или поддомен) и Docker. На VPS:

```
git clone https://github.com/DanMEP1/games.git
cd games/server
# отредактируйте docker-compose.yml: ВАШ_IP и ПАРОЛЬ
docker compose up -d --build
```

## 2. HTTPS
Сайт открыт по https, поэтому сигнальный сервер тоже должен быть по https (wss). Самый простой путь: Caddy.

```
# /etc/caddy/Caddyfile
peer.ваш-домен.ru {
  reverse_proxy localhost:9000
}
```

## 3. Настройка сайта
В файле `config.js` замените строку `PEER_OPTIONS`:

```js
PEER_OPTIONS: {
  host: 'peer.ваш-домен.ru', port: 443, secure: true, path: '/',
  config: { iceServers: [
    { urls: 'stun:ВАШ_IP:3478' },
    { urls: 'turn:ВАШ_IP:3478', username: 'igra', credential: 'ПАРОЛЬ' }
  ] }
},
```

и загрузите `config.js` на GitHub. Все игроки должны открыть сайт заново (Ctrl+F5).

Если TURN не нужен (у всех обычный домашний интернет), его блок и `turn:` в `iceServers` можно не добавлять.
