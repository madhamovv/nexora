"""Nexora same-origin community API."""
import hashlib
import os
import secrets
import sqlite3
import time
from collections import defaultdict, deque
from pathlib import Path
from threading import Lock
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, Field, StringConstraints
from typing_extensions import Annotated

app = FastAPI(title="Nexora")
DB = os.getenv("NEXORA_DB", "nexora.db")
TTL = 604800
secure = os.getenv("NEXORA_HTTPS", "1") == "1"
limits = defaultdict(deque)
lock = Lock()


def connection():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def init():
    db = connection()
    db.executescript("""
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(
      name TEXT PRIMARY KEY, salt BLOB NOT NULL, digest BLOB NOT NULL, bio TEXT DEFAULT '');
    CREATE TABLE IF NOT EXISTS sessions(
      token TEXT PRIMARY KEY, owner TEXT REFERENCES users(name), expires INTEGER);
    CREATE TABLE IF NOT EXISTS posts(
      id INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT REFERENCES users(name),
      topic TEXT, title TEXT, body TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS comments(
      id INTEGER PRIMARY KEY AUTOINCREMENT, post INTEGER REFERENCES posts(id) ON DELETE CASCADE,
      author TEXT REFERENCES users(name), body TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE INDEX IF NOT EXISTS thread ON comments(post,id);
    CREATE TABLE IF NOT EXISTS votes(
      post INTEGER REFERENCES posts(id) ON DELETE CASCADE, author TEXT REFERENCES users(name),
      value INTEGER CHECK(value IN (-1,1)), PRIMARY KEY(post,author));
    CREATE TABLE IF NOT EXISTS follows(
      fan TEXT REFERENCES users(name), target TEXT REFERENCES users(name), PRIMARY KEY(fan,target));
    """)
    db.close()


init()


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in ("GET", "HEAD"):
        if request.headers.get("x-nexora") != "1" or request.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse({"detail": "Forbidden"}, 403)
        if int(request.headers.get("content-length", "0")) > 65536:
            return JSONResponse({"detail": "Too large"}, 413)
        auth = request.url.path in ("/api/login", "/api/register")
        with lock:
            now = time.monotonic()
            bucket = limits[request.client.host, auth]
            while bucket and bucket[0] < now - 60:
                bucket.popleft()
            if len(bucket) >= (12 if auth else 90):
                return JSONResponse({"detail": "Try again in a minute"}, 429)
            bucket.append(now)
    response = await call_next(request)
    response.headers.update({"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
                             "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
    return response


@app.get("/", response_class=HTMLResponse)
def home():
    return Path(__file__).with_name("index.html").read_text().replace('<html lang="uz"', '<html data-server="1" lang="uz"', 1).replace("/* SOCIAL */", Path(__file__).with_name("social.js").read_text())


def token(req):
    return hashlib.sha256(req.cookies.get("nex_session", "").encode()).hexdigest()


def current(db, req, required=True):
    row = db.execute("SELECT owner FROM sessions WHERE token=? AND expires>?", (token(req), time.time())).fetchone()
    if row:
        return row[0]
    if required:
        raise HTTPException(401, "Sign in")


class Credentials(BaseModel):
    name: str = Field(pattern=r"^[a-zA-Z0-9_]{3,24}$")
    password: str = Field(min_length=8, max_length=128)


@app.post("/api/register")
@app.post("/api/login")
def auth(data: Credentials, request: Request, response: Response):
    name = data.name.lower()
    signup = request.url.path.endswith("/register")
    with connection() as db:
        row = db.execute("SELECT * FROM users WHERE name=?", (name,)).fetchone()
        salt = secrets.token_bytes(16) if signup or not row else row["salt"]
        digest = hashlib.scrypt(data.password.encode(), salt=salt, n=32768, r=8, p=3, maxmem=67108864)
        if signup:
            if not db.execute("INSERT OR IGNORE INTO users(name,salt,digest) VALUES(?,?,?)", (name,salt,digest)).rowcount:
                raise HTTPException(409, "Username taken")
        elif not row or not secrets.compare_digest(digest, row["digest"]):
            raise HTTPException(401, "Invalid login")
        value = secrets.token_urlsafe(32)
        db.execute("DELETE FROM sessions WHERE expires<=? OR token=?", (time.time(),token(request)))
        db.execute("INSERT INTO sessions VALUES(?,?,?)", (hashlib.sha256(value.encode()).hexdigest(),name,time.time()+TTL))
    response.set_cookie("nex_session", value, max_age=TTL, httponly=True, secure=secure, samesite="lax")
    return {"name": name}


@app.post("/api/logout")
def logout(request: Request, response: Response):
    with connection() as db:
        db.execute("DELETE FROM sessions WHERE token=?", (token(request),))
    response.delete_cookie("nex_session")
    return {}


Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class Post(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    topic: Literal["Robotics","Programming","Electronics","AI","Aerospace","3D Printing","Other"]
    body: Text


class Comment(BaseModel):
    body: Text


class Profile(BaseModel):
    bio: str = Field(max_length=240)


@app.get("/api/feed")
def feed(request: Request, before: int = 9223372036854775807):
    with connection() as db:
        me = current(db,request,False)
        rows = db.execute("""SELECT p.*,u.bio,
          (SELECT count(*) FROM comments WHERE post=p.id) comments,
          (SELECT coalesce(sum(value),0) FROM votes WHERE post=p.id) score,
          (SELECT value FROM votes WHERE post=p.id AND author=?) mine
          FROM posts p JOIN users u ON u.name=p.author WHERE p.id<? ORDER BY p.id DESC LIMIT 50""",(me,before))
        return dict(me=me, posts=[dict(r) for r in rows],
                    following=[r[0] for r in db.execute("SELECT target FROM follows WHERE fan=?",(me,))],
                    bio=db.execute("SELECT bio FROM users WHERE name=?",(me,)).fetchone()[0] if me else "")


@app.post("/api/profile")
def profile(data: Profile, request: Request):
    with connection() as db:
        db.execute("UPDATE users SET bio=? WHERE name=?",(data.bio.strip(),current(db,request)))
    return {}


@app.put("/api/follow/{name}")
def follow(name: str, enabled: bool, request: Request):
    with connection() as db:
        me = current(db,request)
        if me == name or not db.execute("SELECT 1 FROM users WHERE name=?",(name,)).fetchone():
            raise HTTPException(400)
        db.execute("INSERT OR IGNORE INTO follows VALUES(?,?)" if enabled else
                   "DELETE FROM follows WHERE fan=? AND target=?", (me,name))
    return {}


@app.post("/api/posts")
def create(data: Post, request: Request):
    with connection() as db:
        return {"id":db.execute("INSERT INTO posts(author,topic,title,body) VALUES(?,?,?,?)",
                                (current(db,request),data.topic,data.title,data.body)).lastrowid}


def check(db, post):
    if not db.execute("SELECT 1 FROM posts WHERE id=?",(post,)).fetchone():
        raise HTTPException(404)


@app.get("/api/posts/{post}/comments")
def comments(post: int):
    with connection() as db:
        check(db,post)
        return [dict(r) for r in db.execute("SELECT * FROM comments WHERE post=? ORDER BY id",(post,))]


@app.post("/api/posts/{post}/comments")
def reply(post: int, data: Comment, request: Request):
    with connection() as db:
        check(db,post)
        db.execute("INSERT INTO comments(post,author,body) VALUES(?,?,?)",(post,current(db,request),data.body))
    return {}


@app.put("/api/posts/{post}/vote")
def vote(post: int, value: int, request: Request):
    if value not in (-1,0,1):
        raise HTTPException(422)
    with connection() as db:
        check(db,post)
        me = current(db,request)
        db.execute("DELETE FROM votes WHERE post=? AND author=?",(post,me))
        if value:
            db.execute("INSERT INTO votes VALUES(?,?,?)",(post,me,value))
    return {}


@app.delete("/api/{kind}/{item}")
def remove(kind: Literal["posts","comments"], item: int, request: Request):
    with connection() as db:
        sql = "DELETE FROM posts WHERE id=? AND author=?" if kind=="posts" else "DELETE FROM comments WHERE id=? AND author=?"
        if not db.execute(sql,(item,current(db,request))).rowcount:
            raise HTTPException(404)
    return {}
