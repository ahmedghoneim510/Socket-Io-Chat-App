# NodeChat — Full Project Documentation

---

## Table of Contents

1. [Project Structure](#1-project-structure)
2. [How a Request Travels Through the Layers](#2-how-a-request-travels-through-the-layers)
3. [server.js — The Entry Point](#3-serverjs--the-entry-point)
4. [How public/ Works with Express](#4-how-public-works-with-express)
5. [Middleware — Protecting Routes](#5-middlewareauthjs--protecting-routes)
6. [Socket.IO — How Real-Time Chat Works](#6-socketio--how-real-time-chat-works)
7. [chat.service.js — Why In-Memory](#7-chatservicejs--why-in-memory)
8. [JWT Flow — How Auth Persists](#8-jwt-flow--how-auth-persists)
9. [Complete Request Flow Summary](#9-complete-request-flow-summary)
10. [API Reference](#10-api-reference)
11. [Socket Events Reference](#11-socket-events-reference)
12. [How to Run](#12-how-to-run)

---

## 1. Project Structure

```
nodechat/
├── server.js                  ← boots everything (Express + Socket.IO + DB)
├── utils/
│   └── db.js                  ← MongoDB connection
├── middleware/
│   └── auth.js                ← JWT guard for protected routes
├── public/
│   └── index.html             ← the entire browser UI (served as static file)
└── modules/
    ├── auth/
    │   ├── auth.routes.js     ← maps URLs to controller
    │   ├── auth.controller.js ← handles req/res
    │   ├── auth.service.js    ← business logic (bcrypt, JWT)
    │   └── auth.validation.js ← validates request body before controller
    ├── user/
    │   ├── user.routes.js
    │   ├── user.controller.js
    │   ├── user.service.js
    │   ├── user.model.js      ← Mongoose schema
    │   └── user.validation.js
    └── chat/
        ├── chat.socket.js     ← Socket.IO event handlers
        └── chat.service.js    ← online users map, message history
```

### Why This Structure?

Each feature (auth, user, chat) lives in its own folder with everything it needs.  
You never have to jump between `controllers/`, `services/`, `models/` to understand one feature.

| Layer | Job | Knows about |
|---|---|---|
| `routes` | maps URL + HTTP method to controller | Express Router |
| `validation` | rejects bad input early | req.body only |
| `controller` | handles req/res, calls service | HTTP (req, res) |
| `service` | pure business logic | Database, JWT, bcrypt |
| `model` | defines DB schema | MongoDB only |
| `socket` | handles WebSocket events, calls service | Socket.IO |

---

## 2. How a Request Travels Through the Layers

Using **POST /api/auth/register** as a full example:

```
Browser
  │
  │  POST /api/auth/register
  │  Body: { name, email, password }
  ▼
server.js
  app.use('/api/auth', authRoutes)
  │
  ▼
auth.routes.js
  router.post('/register', validateRegister, register)
  │
  ├── validateRegister()          ← Step 1: is the input valid?
  │     name missing?   → 400 "Name is required"    (stops here)
  │     email invalid?  → 400 "Invalid email"        (stops here)
  │     password < 6?   → 400 "Password too short"   (stops here)
  │     all good?       → next()  (continues)
  │
  ▼
auth.controller.js  register()   ← Step 2: handle the HTTP request
  │   pulls name/email/password from req.body
  │   calls authService.register(name, email, password)
  │
  ▼
auth.service.js  register()      ← Step 3: business logic
  │   User.findOne({ email })    → already exists? throw 400
  │   bcrypt.hash(password, 10)  → hash the password
  │   User.create({...})         → save to MongoDB
  │   jwt.sign({ id, name })     → create a token
  │   return { token, user }
  │
  ▼  (result travels back up)
auth.controller.js
  res.status(201).json({ token, user })
  │
  ▼
Browser receives:
  {
    "token": "eyJhbGci...",
    "user": { "id": "...", "name": "Ahmed", "email": "ahmed@..." }
  }
```

---

## 3. `server.js` — The Entry Point

```js
import 'dotenv/config';
```
This is the **first line** — it loads your `.env` file into `process.env` before anything else.  
Without this, `process.env.JWT_SECRET` would be `undefined` everywhere.

```js
const app = express();
app.use(cors());
```
`cors()` adds response headers that tell browsers it is allowed to call this API from any origin.  
Without this, browsers block requests from a different port or domain.

```js
app.use(express.json());
```
Parses incoming request bodies from JSON string into a JavaScript object.  
Without this, `req.body` would be `undefined` when the browser sends `{ email, password }`.

```js
app.use(express.static('public'));
```
Serves every file inside the `public/` folder directly to the browser.  
`GET /` → sends `public/index.html`  
This is how the browser gets the UI without needing a separate frontend server.

```js
app.use('/api/auth',  authRoutes);
app.use('/api/users', userRoutes);
```
Mounts the route modules under their URL prefixes.  
Any request starting with `/api/auth` is handled entirely by the auth module.

```js
const server = http.createServer(app);
const io     = new Server(server, { cors: { origin: '*' } });
```
Express alone only handles HTTP. To add WebSockets, you wrap Express in a raw Node HTTP server, then give that same server to Socket.IO.  
Now **both HTTP and WebSocket** run on the same port (3000).

```js
initChatSocket(io);
```
Registers all Socket.IO event listeners. Must be called before `server.listen`.

```js
await connectDB();
server.listen(PORT, ...);
```
Connects to MongoDB **first**, then starts accepting traffic.  
This order matters — if the DB fails, the server never starts rather than starting broken.

---

## 4. How `public/` Works with Express

```
User visits http://localhost:3000
        │
        ▼
Express: app.use(express.static('public'))
  finds public/index.html → sends it to the browser
        │
        ▼
Browser reads the HTML, finds this script tag:
  <script src="/socket.io/socket.io.js">
        │
        ▼
Browser requests GET /socket.io/socket.io.js
  Socket.IO handles this URL automatically
  sends its client-side library to the browser
        │
        ▼
Browser now has everything it needs to connect via WebSocket
```

### The Two Screens

`index.html` is a single file with two `<div>` sections:

```html
<div id="auth-screen">   ← shown on load (login / register)
<div id="chat-screen">   ← shown after successful login
```

JavaScript shows/hides them by toggling `display: none / flex`.  
There is no page reload — everything happens in one page.

### What the Browser Does on Load

```
Page loads
  │
  ├── Check localStorage for a saved token
  │     Token exists?
  │       → socket.connect()
  │       → socket.emit('authenticate', token)
  │       → server responds 'authenticated' → show chat screen
  │     No token?
  │       → show auth screen (login/register forms)
```

### What Happens After Login

```
User submits login form
  │
  ├── fetch('/api/auth/login', { email, password })   ← HTTP POST
  │     Response: { token, user }
  │
  ├── localStorage.setItem('nodechat_token', token)   ← save token
  │
  ├── socket.connect()
  ├── socket.emit('authenticate', token)              ← WebSocket auth
  │
  └── server replies 'authenticated' → switch to chat screen
```

---

## 5. `middleware/auth.js` — Protecting Routes

```js
// Request header:
// Authorization: Bearer eyJhbGciOiJIUzI1NiJ9...
//                ^^^^^^  ^^^^^^^^^^^^^^^^^^^^^^^
//                scheme  the actual token

const [scheme, token] = authHeader.split(' ');
```

```js
const decoded = jwt.verify(token, process.env.JWT_SECRET);
req.userId = decoded.id;
next();
```

- `jwt.verify` checks the token signature and expiry date
- If valid → attaches `req.userId` and calls `next()` (request continues to controller)
- If invalid/expired → returns `401 Unauthorized` and **never calls `next()`** (request stops here)

```js
// user.routes.js
router.get('/me', authMiddleware, getMe);
//                ^^^^^^^^^^^^^
//                runs first, blocks unauthenticated requests
```

The middleware sits **between** the route and the controller.  
The controller (`getMe`) only runs if the middleware calls `next()`.

---

## 6. Socket.IO — How Real-Time Chat Works

### Connection and Authentication

```
Browser                              Server
   │                                    │
   │  socket.connect()                  │
   │───────────────────────────────────▶│  io.on('connection', socket => ...)
   │                                    │  socket exists but is NOT authenticated yet
   │
   │  socket.emit('authenticate', token)│
   │───────────────────────────────────▶│  jwt.verify(token)
   │                                    │  chatService.addUser(socket.id, userId, name)
   │                                    │  socket.join('general')
   │◀───────────────────────────────────│  socket.emit('authenticated', { userId, name })
   │◀───────────────────────────────────│  socket.emit('general_history', [...last 100 msgs])
   │◀───────────────────────────────────│  io.emit('users_update', [...all online users])
   │                                    │     ↑ sent to EVERY connected client
```

### Sending a General Message

```
Browser A                            Server                        Browser B, C, D...
   │                                    │                                │
   │  socket.emit('general_message',    │                                │
   │    'Hello everyone!')              │                                │
   │───────────────────────────────────▶│                                │
   │                                    │  chatService.addGeneralMessage(msg)
   │                                    │  io.to('general').emit(...)    │
   │◀───────────────────────────────────│────────────────────────────────▶
   │  (receives own message back)       │  every client in 'general' room gets it
```

`io.to('general')` broadcasts to **everyone** in the room, including the sender.  
`socket.join('general')` was called at authentication time, so all authenticated users are in this room.

### Sending a Private Message

```
Browser A                            Server                        Browser B
   │                                    │                                │
   │  socket.emit('private_message',    │                                │
   │    { toUserId: 'B_id', text })     │                                │
   │───────────────────────────────────▶│                                │
   │                                    │  chatService.getSocketId('B_id')
   │                                    │  → returns B's socket.id
   │                                    │  io.to(B_socketId).emit(msg)   │
   │◀───────────────────────────────────│────────────────────────────────▶
   │  socket.emit back to sender        │  only Browser B receives it
   │  (so you see your own message)     │
```

### When a User Disconnects

```
Browser closes tab / loses connection
  │
  ▼
Server: socket.on('disconnect')
  chatService.removeUser(userId, socket.id)
  io.emit('users_update', updated list)
         ↑
         every client's sidebar refreshes automatically
```

---

## 7. `chat.service.js` — Why In-Memory

```js
const onlineUsers    = new Map();  // who is online right now
const generalMessages = [];        // last 100 messages
```

These are plain JavaScript variables in Node's process memory.

| | In-Memory (current) | With Redis + MongoDB |
|---|---|---|
| Speed | Instant | Fast (network round-trip) |
| Survives restart | No | Yes |
| Multi-server | No | Yes |
| Complexity | Simple | More setup |

For a learning project or single server, in-memory is fine.  
For production, replace `onlineUsers` with Redis and save messages to MongoDB.

### How `onlineUsers` Map Works

```js
// Key = userId, Value = { socketId, userId, name }
onlineUsers.set('abc123', {
  socketId: 'xyz789',   // Socket.IO's internal ID for this connection
  userId:   'abc123',   // MongoDB user _id
  name:     'Ahmed'
});

// To send a private message to 'abc123':
const { socketId } = onlineUsers.get('abc123');
io.to(socketId).emit('private_message', msg);
```

When the same user opens a new tab, their entry is **replaced** (same userId, new socketId).  
This prevents duplicate entries in the online users list.

---

## 8. JWT Flow — How Auth Persists

```
1. User logs in
   └── server returns { token: "eyJ..." }

2. Browser saves it
   └── localStorage.setItem('nodechat_token', token)

3. User refreshes the page
   └── JS reads token from localStorage
   └── socket.emit('authenticate', token)
   └── server verifies → user is back in chat

4. Every HTTP API call includes it
   └── Authorization: Bearer eyJ...
   └── middleware/auth.js verifies it
   └── req.userId is set for the controller

5. Token expires after 7 days
   └── server returns 401
   └── browser clears localStorage
   └── user sees login screen again
```

The token payload `{ id, name }` is **signed** with `JWT_SECRET`.  
Anyone can read the payload (it's just base64), but nobody can **fake** it without knowing the secret key.

---

## 9. Complete Request Flow Summary

```
public/index.html  (browser UI, served as a static file)
       │
       │── HTTP ──────────────────────────────────────────────
       │
       │  POST /api/auth/register     Register a new user
       │  POST /api/auth/login        Login, get token
       │  POST /api/auth/logout       (client deletes token)
       │  GET  /api/users/me          Get own profile (needs token)
       │
       │── WebSocket ─────────────────────────────────────────
       │
       │  emit  → authenticate        Verify token, join general room
       │  emit  → general_message     Send message to everyone
       │  emit  → private_message     Send message to one user
       │
       │  on    ← authenticated       Confirmed, here is your user info
       │  on    ← general_history     Last 100 messages on join
       │  on    ← general_message     New message from anyone
       │  on    ← private_message     New DM for you
       │  on    ← users_update        Sidebar refresh (join/leave)
       │  on    ← auth_error          Token was invalid
       │
       ▼
server.js  (port 3000 handles both HTTP and WebSocket)
       │
       ├── /api/auth/*   → modules/auth/
       ├── /api/users/*  → modules/user/
       ├── /*            → public/index.html  (static files)
       └── ws://         → modules/chat/
```

---

## 10. API Reference

| Method | URL | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/api/auth/register` | No | `{ name, email, password }` | `{ token, user }` |
| POST | `/api/auth/login` | No | `{ email, password }` | `{ token, user }` |
| POST | `/api/auth/logout` | No | — | `{ message }` |
| GET | `/api/users/me` | Yes | — | `{ user }` |

**Auth header format:**
```
Authorization: Bearer eyJhbGciOiJIUzI1NiJ9...
```

---

## 11. Socket Events Reference

### Client → Server

| Event | Payload | Description |
|---|---|---|
| `authenticate` | `token` (string) | Verify JWT, join rooms, get history |
| `general_message` | `text` (string) | Send a message to the general room |
| `private_message` | `{ toUserId, text }` | Send a DM to a specific user |

### Server → Client

| Event | Payload | Description |
|---|---|---|
| `authenticated` | `{ userId, name }` | Auth succeeded |
| `auth_error` | `message` (string) | Auth failed |
| `general_history` | `[...messages]` | Last 100 messages on join |
| `general_message` | `{ fromId, from, text, ts }` | New message in general room |
| `private_message` | `{ fromId, from, toId, text, ts }` | New private message |
| `users_update` | `[{ userId, name }]` | Current online users list |

---

## 12. How to Run

**1. Start MongoDB**
```bash
# Local
sudo systemctl start mongod

# Docker
docker run -d --name mongo \
  -e MONGO_INITDB_ROOT_USERNAME=admin \
  -e MONGO_INITDB_ROOT_PASSWORD=password \
  -p 27017:27017 mongo
```

**2. Install dependencies**
```bash
npm install
```

**3. Configure `.env`**
```env
PORT=3000
MONGO_URI=mongodb://admin:password@localhost:27017/nodechat?authSource=admin
JWT_SECRET=your_secure_secret_here
```

**4. Start the server**
```bash
npm run dev    # development (auto-restart)
npm start      # production
```

**5. Open the app**
```
http://localhost:3000
```
