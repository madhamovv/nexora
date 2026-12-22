# Nexora

Multilingual tech community in Uzbek, English and Russian.

## Run the full community on Linux

Use Python 3.12. From the repository root run

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
NEXORA_HTTPS=0 python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/ and register. Use another browser profile for a second account. The HTTP override is for loopback development only. Never serve the repository directory with a generic file server since it may contain your database.

FastAPI serves the UI and same-origin API. SQLite stores profiles, salted scrypt password hashes, hashed session tokens, posts, votes, comments and follows. Session cookies are HttpOnly and expire in seven days. Language, theme and bookmarks stay on the device. A shared browser profile shares bookmarks. The feed loads 50 posts per page. Search and sorting apply to loaded posts. Refresh to see new content.

## Deployment

Use one persistent Linux instance with Python 3.12. Install requirements.txt and set NEXORA_DB to a writable file on a persistent volume, for example /data/nexora.db. Keep NEXORA_HTTPS=1 behind HTTPS. Start with

```sh
python -m uvicorn app:app --host 0.0.0.0 --port "${PORT:-8000}"
```

Back up SQLite with its backup API. Configure proxy request limits, abuse reporting, account recovery and moderation before opening registration at scale. The in-process throttle is for small deployments. Never commit a database, secrets or backups.

## Tests

```sh
python -m pip install httpx
python -m unittest test_api
```

The test uses an isolated temporary database and two accounts.

## Static preview

[GitHub Pages](https://madhamovv.github.io/nexora/) runs independently using [GitHub Issues](https://github.com/madhamovv/nexora/issues). It has no access to the server database. Post drafts in this mode open GitHub for confirmation and can appear in browser history. Avoid private information. Topic prefixes such as [Robotics] select a category. Three built-in Lab guides remain available when the public API is rate limited.
