# NodeChat (Express + Mongo + Socket.IO)

Quick setup instructions.

1. Install dependencies

```bash
npm install
```

2. Start MongoDB + mongo-express (optional)

```bash
docker-compose up -d
```

3. Create a `.env` file (optional). Example:

```
PORT=3000
MONGO_HOST=mongodb
MONGO_DB=nodechat
MONGO_INITDB_ROOT_USERNAME=admin
MONGO_INITDB_ROOT_PASSWORD=password
JWT_SECRET=your_jwt_secret
```

4. Run server

```bash
npm run dev
```

API endpoints:

- `POST /api/auth/register` { name, email, password }
- `POST /api/auth/login` { email, password }
- `POST /api/auth/logout`

Socket.IO:

- On connect server emits event `socketId` with the socket id.

Frontend demo:

- Open http://localhost:3000 to load `public/index.html`, see your socket id and test the protected endpoint by pasting a JWT.
