# Чек это проигрыш — сайт покерного клуба

Нужны Node.js 20+ и MariaDB (в OSPanel включите модуль MariaDB и создайте базу `poker`).

```
cd server
npm i
copy .env.example .env      (macOS/Linux: cp)
npx prisma migrate dev --name init
npm run dev                 # API на http://localhost:3001

cd ../web
npm i
npm run dev                 # сайт на http://localhost:5173
```

Вход админа: логин `admin`, пароль `admin12345` (меняются в `server/.env` до первого запуска).
Продакшен: `npm run build` в `web`, затем `NODE_ENV=production npm start` в `server` — API сам отдаёт `web/dist`. Нужен HTTPS.

После обновления с прошлой версии: `cd server`, затем `npx prisma migrate dev --name venue`. Адрес заполняется в админке, блок «Место проведения».

Обновление: `cd server`, затем `npx prisma migrate dev --name timers` (таблица Timer заменена на GameTimer, у пользователей появились имя и фамилия). Экран таймера для участников: адрес `/tv/номер-турнира`.
