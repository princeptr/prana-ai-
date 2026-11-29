import test from "node:test";
import assert from "node:assert/strict";

test("health endpoint responds with app identity", async () => {
  const { default: http } = await import("node:http");
  const { spawn } = await import("node:child_process");
  const port = 3400 + Math.floor(Math.random() * 500);
  const child = spawn(process.execPath, ["server.js"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
  try {
    let response;
    for (let i=0; i<30; i++) {
      try { response = await fetch(`http://127.0.0.1:${port}/api/health`); break; }
      catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(response, "server should start");
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.ok, true);
    assert.equal(data.app, "PRANA AI");
  } finally { child.kill(); }
});

test("invalid coordinates are rejected", async () => {
  const { spawn } = await import("node:child_process");
  const port = 3900 + Math.floor(Math.random() * 500);
  const child = spawn(process.execPath, ["server.js"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
  try {
    let response;
    for (let i=0; i<30; i++) {
      try { response = await fetch(`http://127.0.0.1:${port}/api/air-quality?lat=999&lon=0`); break; }
      catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.equal(response.status, 400);
  } finally { child.kill(); }
});
