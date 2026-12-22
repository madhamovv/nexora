import os
import tempfile
import unittest
from pathlib import Path
from fastapi.testclient import TestClient

temp = tempfile.TemporaryDirectory()
os.environ["NEXORA_DB"] = str(Path(temp.name) / "test.db")
from app import app


class Community(unittest.TestCase):
    def test_two_accounts(self):
        a,b = [TestClient(app,base_url="https://testserver", headers={"X-Nexora":"1"}) for _ in range(2)]
        post = dict(title="Telemetry", topic="Robotics", body="Hello")
        self.assertEqual(a.post("/api/posts",json=post).status_code,401)
        for client,name in [(a,"alice"),(b,"bob")]:
            data = dict(name=name,password="test-only-123")
            self.assertEqual(client.post("/api/register",json=data).status_code,200)
            self.assertEqual(client.post("/api/register",json=data).status_code,409)
        self.assertEqual(a.post("/api/profile",json={"bio":"Maker"}).status_code,200)
        self.assertEqual(a.post("/api/posts",json={**post,"title":" "}).status_code,422)
        pid=a.post("/api/posts",json=post).json()["id"]
        url=f"/api/posts/{pid}"
        self.assertEqual(b.delete(url).status_code,404)
        self.assertEqual(b.put("/api/follow/alice?enabled=true").status_code,200)
        for v in (1,1,-1,0,1):
            self.assertEqual(b.put(url+f"/vote?value={v}").status_code,200)
            self.assertEqual(a.get("/api/feed").json()["posts"][0]["score"],v)
        self.assertEqual(b.post(url+"/comments",json={"body":"Test"}).status_code,200)
        state=b.get("/api/feed").json()
        self.assertEqual(state["following"],["alice"])
        self.assertEqual(state["posts"][0]["bio"],"Maker")
        self.assertEqual(state["posts"][0]["comments"],1)
        comment=a.get(url+"/comments").json()[0]
        self.assertEqual(a.delete('/api/comments/'+str(comment['id'])).status_code,404)
        self.assertEqual(b.delete('/api/comments/'+str(comment['id'])).status_code,200)
        self.assertEqual(a.delete(url).status_code,200)
        self.assertEqual(b.get("/api/feed").json()["posts"],[])
        self.assertEqual(b.post("/api/logout").status_code,200)
        self.assertIsNone(b.get("/api/feed").json()["me"])
        self.assertEqual(b.post("/api/login",json=data).status_code,200)
        self.assertEqual(b.post("/api/logout",headers={"X-Nexora":"0"}).status_code,403)
        self.assertIn("function socialUI",b.get("/").text)
