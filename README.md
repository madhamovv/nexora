# Nexora

Multilingual tech community in Uzbek, English and Russian.

## Vercel and Supabase

[Open Nexora](https://nexoraforum.vercel.app/)

The production edition supports email signup, recovery, profiles, follows, search, voting, editable posts and comments, image and video attachments, private messages, read receipts, conversation blocking, in-app alerts and a moderation queue. The interface supports Uzbek, English and Russian.

### Fresh project setup

1. Apply `cloud/schema.sql`, `cloud/community.sql`, `cloud/access.sql`, `cloud/handles.sql`, `cloud/media.sql` and `cloud/support.sql` in order to an empty Supabase project. These are one-time migrations.
2. Set the Auth site URL and allowed redirect to your production origin. Enable email confirmation. Configure a production SMTP sender before opening signups to a wider audience.
3. Set `CLOUD_URL` and `CLOUD_KEY` in Vercel. Use a **publishable** key. Both values ship in the browser bundle. Do not supply secrets or a service-role key.
4. Run `npm ci` and `npm run build` with Node 24 or later and deploy only `dist`. For local builds, `node --env-file=.env.local cloud/build.mjs` reads these two variables. Never serve the repository root.
5. GitHub Pages forwards visitors to Vercel. This project uses direct Vercel deployments. Deploy again after changing GitHub source.

### Privacy and limits

Profiles, posts, attachments, votes and comments are public. The private Storage bucket gives readers one-hour signed links to published attachments. Each post supports one JPG, PNG, WebP, MP4, WebM, STL or 3MF file up to 20 MiB. Users can block direct messages. Only participants can read a thread through the app. Messages are stored in the database without end-to-end encryption. In-app notifications and open chats refresh periodically while the tab is visible. Bookmarks stay on the device. The saved feed retrieves up to 200 recent saved identifiers.

### Moderation

No account is promoted automatically. Only a database administrator should grant access. Verify the intended owner's confirmed Auth UUID independently. In the Supabase SQL editor, replace the placeholder below with that UUID. Sign out and back in to refresh the menu.

```sql
insert into nexora_private.moderators(account)
select p.id from public.profiles p join auth.users u on p.id=u.id
where p.id = '<verified-user-uuid>'::uuid and u.email_confirmed_at is not null
and coalesce(u.raw_app_meta_data->>'nexora_mode','') <> 'username';
```

This role can review reports and remove public posts and comments. It cannot view other people's private messages. Without a moderator, reports remain queued.

### Integration checks

Use an isolated test project. The tests write data. Provide three disposable confirmed Auth fixtures in a local JSON array with id, email and password for each. Only addresses ending in @example.invalid are accepted. Create a profile for the third account and grant it the test moderator role. Supply a small JPEG and MP4 as test fixtures. Remove the accounts and test data afterwards. Never commit the fixture file.

```sh
node --env-file=.env.local tests/community.mjs /private/accounts.json /private/test.jpg /private/test.mp4
node --env-file=.env.local cloud/build.mjs
npm install --no-save --package-lock=false jsdom@26
node tests/ui.cjs /private/accounts.json
```

The first test checks the live API and file transfers. The second uses a simulated DOM with a built client. Neither sends a confirmation email.

## Uploads

Deploy cloud/upload.ts and its sibling clean.js as the nexora-upload Supabase Edge Function. It authenticates each bearer token with Auth.getUser before reading the file. Keep the service key on the server. Set the allowed origin for your site. Apply media.sql to close direct client uploads. Public posts and their attachments are visible to visitors.

Images are flattened onto white, resized to 1920 px maximum and re-encoded as JPEG. Video is remuxed. STL is rebuilt as binary. Only simple core mesh 3MF files are supported. Auxiliary files, slicer settings and metadata are discarded. The model XML limit is 10 MB and ASCII STL is limited to 8 MB. Total input and output must each fit within 20 MiB. Validation is not a malware scan.

## Mobile sign-in

Deploy cloud/register.ts as the nexora-register Supabase Edge Function with gateway JWT checks off. The handler checks the publishable key. Set the allowed origin in that file to match your site. Username accounts use internal accounts.invalid aliases with no email recovery. Never rely on these aliases for proof of identity. Enable Google and Apple in Supabase Auth with your own provider credentials to activate the corresponding buttons. Run tests/registration.mjs and tests/handle-ui.cjs only against disposable installations.

## Run the local SQLite edition on Linux

Use Python 3.12. From the repository root run

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
NEXORA_HTTPS=0 python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/ and register. Use another browser profile for a second account. The HTTP override is for loopback development only. Never serve the repository directory with a generic file server since it may contain your database.

FastAPI serves the UI and same-origin API. SQLite stores profiles, salted scrypt password hashes, hashed session tokens, posts, votes, comments and follows. Session cookies are HttpOnly and expire in seven days. Language, theme and bookmarks stay on the device. A shared browser profile shares bookmarks. The feed loads 50 posts per page. Search and sorting apply to loaded posts. Refresh to see new content.

## SQLite deployment

Use one persistent Linux instance with Python 3.12. Install requirements.txt and set NEXORA_DB to a writable file on a persistent volume, for example /data/nexora.db. Keep NEXORA_HTTPS=1 behind HTTPS. Start with

```sh
python -m uvicorn app:app --host 0.0.0.0 --port "${PORT:-8000}"
```

Back up SQLite with its backup API. Configure proxy request limits, abuse reporting, account recovery and moderation before opening registration at scale. The in-process throttle is for small deployments. Never commit a database, secrets or backups.

## SQLite tests

```sh
python -m pip install httpx
python -m unittest test_api
```

The test uses an isolated temporary database and two accounts.

## Static preview

The original standalone index.html runs independently using [GitHub Issues](https://github.com/madhamovv/nexora/issues). It has no access to the server database. Post drafts in this mode open GitHub for confirmation and can appear in browser history. Avoid private information. Topic prefixes such as [Robotics] select a category. Three built-in Lab guides remain available when the public API is rate limited.

## Contact admin

Signed-in members can submit five requests per hour and view replies in the same panel. Until an administrator is assigned, requests remain queued with a visible notice. Moderators use the support inbox to reply once per request. Run tests/support.sql in a disposable project after the migrations to verify access controls. It rolls back the fixtures.
