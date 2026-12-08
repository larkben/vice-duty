# vice-duty

don't even ask me why I vibe coded this

## Run locally

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer
- npm

### Install

```bash
npm ci
```

### Build and start

```bash
npm run build
npm start
```

Open `http://localhost:3000` in your browser. Set `PORT` or `HOST` to change the server address, for example:

```bash
HOST=127.0.0.1 PORT=8080 npm start
```

## Deploy to Railway

1. Add a Volume in the Railway service settings and mount it at `/data`.
2. Add these service variables:

```text
DB_PATH=/data/vice-duty.sqlite
HOST=0.0.0.0
```

Do not set `PORT`; Railway provides it automatically.

Use these Railway build and start commands:

```text
Build command: npm ci && npm run build
Start command: npm start
```

The `/data` volume is shared persistent storage for the SQLite database and its WAL files. Keep the service at one replica: SQLite is a local, single-node database and is not designed for concurrent writes across multiple replicas.

## Tests

```bash
TMPDIR=/tmp npm test
```
