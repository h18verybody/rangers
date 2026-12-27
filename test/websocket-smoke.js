'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { WebSocket } = require('ws');

async function getFreePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitForHealth(baseUrl, child) {
  const started = Date.now();
  while (Date.now() - started < 10000) {
    if (child.exitCode !== null) throw new Error(`Game server exited with code ${child.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Game server did not become healthy in time');
}

function waitForMessage(ws, predicate, timeoutMs = 10000, label = 'matching WebSocket message') {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}`)), timeoutMs);
    const onMessage = data => {
      let message;
      try { message = JSON.parse(data.toString()); } catch { return; }
      if (!predicate(message)) return;
      clearTimeout(timer);
      ws.off('message', onMessage);
      resolve(message);
    };
    ws.on('message', onMessage);
  });
}

async function main() {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), MAX_ROOMS: '4' },
    stdio: 'ignore'
  });
  let socket;
  let siegeSocket;

  try {
    await waitForHealth(baseUrl, child);

    const badContentType = await fetch(`${baseUrl}/api/join`, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"mode":"coop"}'
    });
    assert.equal(badContentType.status, 400, 'non-JSON join payload should be rejected');

    const malformedPath = await fetch(`${baseUrl}/%E0%A4%A`);
    assert.equal(malformedPath.status, 400, 'malformed URL encoding should return 400');

    const joinedResponse = await fetch(`${baseUrl}/api/join`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'WS tester', room: '', mode: 'coop', hull: 'fast', settings: {} })
    });
    assert.equal(joinedResponse.status, 200);
    const joined = await joinedResponse.json();
    assert.match(joined.playerId, /^[a-f0-9]{32}$/, 'player session id should be 128-bit hex');
    const wrongModeJoin = await fetch(`${baseUrl}/api/join`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Wrong mode', room: joined.room, mode: 'siege', hull: 'fast', settings: {} })
    });
    assert.equal(wrongModeJoin.status, 409, 'joining a room through the wrong mode must be rejected before creating a player');

    const baseAssetResponse = await fetch(`${baseUrl}/base-helios-059.webp`);
    assert.equal(baseAssetResponse.status, 200);
    assert.match(baseAssetResponse.headers.get('content-type'), /image\/webp/);
    assert.ok(Number(baseAssetResponse.headers.get('content-length')) > 200000);

    socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin: baseUrl });
    await new Promise((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });

    const firstStatePromise = waitForMessage(socket, message => message.type === 'state');
    socket.send(JSON.stringify({ type: 'hello', room: joined.room, player: joined.playerId }));
    const firstState = await firstStatePromise;
    assert.equal(firstState.state.players.length, 1);

    const movementStatePromise = waitForMessage(socket, message => {
      if (message.type !== 'state' || !Array.isArray(message.state.players)) return false;
      const me = message.state.players.find(player => player.id === joined.playerId);
      return Boolean(me && Math.hypot(me.vx || 0, me.vy || 0) > 0.1);
    });
    socket.send(JSON.stringify({ type: 'input', input: { up: true, down: false, turnLeft: false, turnRight: false, boost: false, shoot: false, aimAngle: 0 } }));
    await movementStatePromise;

    const actionPromise = waitForMessage(socket, message => message.type === 'action_result');
    socket.send(JSON.stringify({ type: 'action', action: 'sell' }));
    const actionResult = await actionPromise;
    assert.equal(actionResult.ok, false, 'selling without ore should not pay credits');

    // Repair station action is a regeneration upgrade, never an instant HP refill.
    const repairActionPromise = waitForMessage(socket, message => message.type === 'action_result' && message.action === 'repair');
    socket.send(JSON.stringify({ type: 'action', action: 'repair' }));
    const repairAction = await repairActionPromise;
    assert.equal(repairAction.ok, true, 'first regeneration level should be affordable with starter credits');
    const repairStatePromise = waitForMessage(socket, message => message.type === 'state' && message.state.players.some(player => player.id === joined.playerId && player.repairLevel === 1));
    const repairState = await repairStatePromise;
    const repairedPilot = repairState.state.players.find(player => player.id === joined.playerId);
    assert.equal(repairedPilot.credits, 20, 'first regeneration upgrade should cost 100 credits');
    assert.equal(repairedPilot.hp, 100, 'regen purchase must not instantly alter HP');

    const chatStatePromise = waitForMessage(socket, message => message.type === 'state' && Array.isArray(message.state.chat) && message.state.chat.some(line => line.text === 'WebSocket test'));
    socket.send(JSON.stringify({ type: 'chat', text: 'WebSocket test' }));
    await chatStatePromise;

    // Replacing a stale connection must not let the old socket's close handler
    // remove the pilot that is now attached to the new socket.
    const previousSocket = socket;
    const previousClosePromise = new Promise(resolve => previousSocket.once('close', resolve));
    const replacementSocket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin: baseUrl });
    await new Promise((resolve, reject) => {
      replacementSocket.once('open', resolve);
      replacementSocket.once('error', reject);
    });
    const replacementStatePromise = waitForMessage(replacementSocket, message => message.type === 'state');
    replacementSocket.send(JSON.stringify({ type: 'hello', room: joined.room, player: joined.playerId }));
    await replacementStatePromise;
    await previousClosePromise;
    const afterReconnect = await waitForMessage(replacementSocket, message => message.type === 'state');
    assert.equal(afterReconnect.state.players.some(player => player.id === joined.playerId), true);
    previousSocket.close();
    socket = replacementSocket;

    const oldPolling = await fetch(`${baseUrl}/api/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(oldPolling.status, 404, 'old polling route should be removed');

    // The new survival mode must be created by the server, expose its
    // authoritative base/wave state, and begin the first wave after countdown.
    const siegeJoinResponse = await fetch(`${baseUrl}/api/join`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Siege tester', room: '', mode: 'siege', hull: 'fast', settings: {} })
    });
    assert.equal(siegeJoinResponse.status, 200);
    const siegeJoin = await siegeJoinResponse.json();
    assert.equal(siegeJoin.mode, 'siege');
    assert.equal(siegeJoin.maxPlayers, 8);
    siegeSocket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin: baseUrl });
    await new Promise((resolve, reject) => {
      siegeSocket.once('open', resolve);
      siegeSocket.once('error', reject);
    });
    const siegeInitialPromise = waitForMessage(siegeSocket, message => message.type === 'state' && message.state.siege);
    siegeSocket.send(JSON.stringify({ type: 'hello', room: siegeJoin.room, player: siegeJoin.playerId }));
    const siegeInitial = await siegeInitialPromise;
    assert.equal(siegeInitial.state.mode, 'siege');
    assert.equal(siegeInitial.state.safeZone, null, 'siege combat must not be disabled by the protected safe zone');
    assert.equal(siegeInitial.state.siege.totalWaves, 15);
    assert.equal(siegeInitial.state.siege.baseHp, 3200);
    // The server intentionally waits five seconds before the first siege wave;
    // allow room for the next simulation and snapshot ticks on a busy CI runner.
    const firstWavePromise = waitForMessage(
      siegeSocket,
      message => message.type === 'state' && message.state.siege?.phase === 'wave',
      12000,
      'the first Siege wave state'
    );
    const firstWave = await firstWavePromise;
    assert.equal(firstWave.state.siege.wave, 1);
    assert.equal(firstWave.state.siege.spawnTotal, 10);

    const hostile = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin: 'http://evil.example' });
    const hostileStatus = await new Promise((resolve, reject) => {
      hostile.once('unexpected-response', (_req, response) => resolve(response.statusCode));
      hostile.once('open', () => reject(new Error('foreign Origin unexpectedly connected')));
      hostile.once('error', () => {});
      setTimeout(() => resolve(null), 3000).unref();
    });
    assert.equal(hostileStatus, 403, 'foreign Origin should be rejected');
    hostile.terminate();

    console.log('PASS: HTTP join and WebSocket hello');
    console.log('PASS: WebSocket input updates server-simulated movement');
    console.log('PASS: action result, repair regeneration upgrade, chat, and reconnect handling work over WebSocket');
    console.log('PASS: 128-bit session ID and same-origin handshake');
    console.log('PASS: foreign Origin, malformed URL, and non-JSON join rejected');
    console.log('PASS: Siege mode creation, 8-pilot capacity, base state and first wave over WebSocket');
  } finally {
    if (socket && socket.readyState === WebSocket.OPEN) socket.close(1000, 'Test complete');
    if (siegeSocket && siegeSocket.readyState === WebSocket.OPEN) siegeSocket.close(1000, 'Test complete');
    child.kill('SIGTERM');
    await new Promise(resolve => {
      if (child.exitCode !== null) return resolve();
      child.once('exit', resolve);
      setTimeout(resolve, 1500).unref();
    });
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
