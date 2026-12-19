'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const net = require('node:net');

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function waitReady(url, child) {
  const start = Date.now();
  while (Date.now() - start < 8000) {
    if (child.exitCode !== null) throw new Error(`server exited: ${child.exitCode}`);
    try { if ((await fetch(`${url}/api/health`)).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  throw new Error('server startup timeout');
}
async function join(url, data) {
  const response = await fetch(`${url}/api/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  assert.equal(response.status, 200);
  return response.json();
}
(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'predel-ws-mock-'));
  const wsDir = path.join(temp, 'ws'); fs.mkdirSync(wsDir);
  fs.writeFileSync(path.join(wsDir, 'index.js'), `const E=require('events'); class WSS extends E { constructor(){super();this.clients=new Set();} handleUpgrade(){} } class WS extends E { static OPEN=1; static CONNECTING=0; static CLOSING=2; static CLOSED=3; } module.exports={WebSocketServer:WSS,WebSocket:WS};`);
  const port = await freePort(); const url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { cwd: path.join(__dirname, '..'), env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), MAX_ROOMS: '12', NODE_PATH: temp }, stdio: 'ignore' });
  try {
    await waitReady(url, child);
    const health = await (await fetch(`${url}/api/health`)).json();
    assert.equal(typeof health.eventLoopP95Ms, 'number', 'health endpoint should expose event-loop delay telemetry');
    const publicRoom = await join(url, { mode: 'coop', name: 'Public', privateLobby: false });
    const privateRoom = await join(url, { mode: 'coop', name: 'Private', privateLobby: true });
    const siegeRoom = await join(url, { mode: 'siege', name: 'Siege' });
    const privateSiegeRoom = await join(url, { mode: 'siege', name: 'Private Siege', privateLobby: true });
    const fullRoom = await join(url, { mode: 'coop', name: 'Full room' });
    for (let index = 1; index < 8; index++) await join(url, { mode: 'coop', room: fullRoom.room, name: `Pilot ${index}` });
    await join(url, { mode: 'coop', room: privateRoom.room, name: 'Private code guest' });
    await join(url, { mode: 'solo', name: 'Solo' });
    const response = await fetch(`${url}/api/lobbies`); assert.equal(response.status, 200);
    const { lobbies } = await response.json();
    const codes = lobbies.map(room => room.code);
    assert.ok(codes.includes(publicRoom.room), 'public coop room should be listed');
    assert.ok(codes.includes(siegeRoom.room), 'public siege room should be listed');
    assert.ok(!codes.includes(privateRoom.room), 'private coop room must not be indexed');
    assert.ok(!codes.includes(privateSiegeRoom.room), 'private siege room must not be indexed');
    assert.ok(!codes.includes(fullRoom.room), 'full room must not be advertised as joinable');
    assert.equal(lobbies.some(room => room.mode === 'solo'), false, 'solo room must not be listed');
    assert.equal(lobbies.find(room => room.code === publicRoom.room).players, 1);
    console.log('PASS: public lobby directory lists joinable coop/siege rooms and excludes private and solo rooms');
  } finally {
    child.kill('SIGTERM');
    await new Promise(resolve => setTimeout(resolve, 120));
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
