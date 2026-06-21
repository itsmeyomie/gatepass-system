/**
 * LAN test relay for phone + PC end-to-end testing.
 * Android POSTs plate captures here; web listens via SSE.
 * Web POSTs approval requests; Android polls and PATCHes decisions back.
 */
import http from 'node:http';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.PORT || 3456);
const captures = new Map();
const approvals = new Map();
const sseClients = new Set();
const approvalSseClients = new Set();

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, status, body) {
  cors(res);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function broadcast(clients, event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of clients) {
    client.write(payload);
  }
}

function toCapture(record) {
  return {
    id: record.id,
    imageUrl: record.imageUrl,
    storagePath: record.storagePath,
    plateNumber: record.plateNumber,
    capturedBy: record.capturedBy,
    capturedByName: record.capturedByName,
    capturedAt: record.capturedAt,
    status: record.status,
    deviceInfo: record.deviceInfo,
    ocrConfidence: record.ocrConfidence ?? null,
  };
}

function toApproval(record) {
  return {
    id: record.id,
    visitorId: record.visitorId,
    visitorName: record.visitorName,
    department: record.department,
    personVisited: record.personVisited,
    purpose: record.purpose,
    decision: record.decision,
    approvingOfficer: record.approvingOfficer ?? record.decidedBy ?? null,
    decidedBy: record.decidedBy ?? record.approvingOfficer ?? null,
    decisionTime: record.decisionTime ?? null,
    remarks: record.remarks ?? null,
    requestedAt: record.requestedAt,
  };
}

function upsertApproval(body) {
  const id = body.id || `a_${Date.now()}_${randomUUID().slice(0, 8)}`;
  const record = {
    id,
    visitorId: body.visitorId || '',
    visitorName: body.visitorName || 'Visitor',
    department: body.department || '',
    personVisited: body.personVisited || '',
    purpose: body.purpose || '',
    decision: body.decision || 'Pending',
    approvingOfficer: body.approvingOfficer ?? body.decidedBy ?? null,
    decidedBy: body.decidedBy ?? body.approvingOfficer ?? null,
    decisionTime: body.decisionTime ?? null,
    remarks: body.remarks ?? null,
    requestedAt: body.requestedAt || new Date().toISOString(),
  };
  approvals.set(id, record);
  return toApproval(record);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  cors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      mode: 'e2e-test-relay',
      captures: captures.size,
      approvals: approvals.size,
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/plate-captures/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(`event: hello\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/plate-captures') {
    const list = [...captures.values()]
      .map(toCapture)
      .sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime());
    sendJson(res, 200, { captures: list });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/plate-captures') {
    try {
      const body = await readBody(req);
      const id = `pc_${Date.now()}_${randomUUID().slice(0, 8)}`;
      const imageUrl = body.imageBase64
        ? `data:image/jpeg;base64,${body.imageBase64}`
        : body.imageUrl || '';

      const record = {
        id,
        imageUrl,
        storagePath: body.storagePath || `test-relay/${id}.jpg`,
        plateNumber: body.plateNumber ?? null,
        capturedBy: body.capturedBy || 'unknown',
        capturedByName: body.capturedByName || 'Security Officer',
        capturedAt: new Date().toISOString(),
        status: 'pending',
        deviceInfo: body.deviceInfo || 'Android test device',
        ocrConfidence: body.ocrConfidence ?? null,
      };

      captures.set(id, record);
      const capture = toCapture(record);
      broadcast(sseClients, 'capture', capture);
      sendJson(res, 201, capture);
    } catch {
      sendJson(res, 400, { error: 'Invalid JSON body' });
    }
    return;
  }

  if (req.method === 'PATCH' && url.pathname.startsWith('/api/plate-captures/')) {
    const id = url.pathname.split('/').pop();
    const existing = captures.get(id);
    if (!existing) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    try {
      const body = await readBody(req);
      if (body.status) existing.status = body.status;
      if (body.plateNumber !== undefined) existing.plateNumber = body.plateNumber;
      captures.set(id, existing);
      const capture = toCapture(existing);
      broadcast(sseClients, 'update', capture);
      sendJson(res, 200, capture);
    } catch {
      sendJson(res, 400, { error: 'Invalid JSON body' });
    }
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/approvals/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(`event: hello\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    approvalSseClients.add(res);
    req.on('close', () => approvalSseClients.delete(res));
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/approvals') {
    const list = [...approvals.values()]
      .map(toApproval)
      .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
    sendJson(res, 200, { approvals: list });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/approvals/bulk') {
    try {
      const body = await readBody(req);
      const items = Array.isArray(body.approvals) ? body.approvals : [];
      const saved = items.map((item) => {
        const approval = upsertApproval(item);
        broadcast(approvalSseClients, 'approval', approval);
        return approval;
      });
      sendJson(res, 201, { approvals: saved });
    } catch {
      sendJson(res, 400, { error: 'Invalid JSON body' });
    }
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/approvals') {
    try {
      const body = await readBody(req);
      const approval = upsertApproval(body);
      broadcast(approvalSseClients, 'approval', approval);
      sendJson(res, 201, approval);
    } catch {
      sendJson(res, 400, { error: 'Invalid JSON body' });
    }
    return;
  }

  if (req.method === 'PATCH' && url.pathname.startsWith('/api/approvals/')) {
    const id = url.pathname.split('/').pop();
    const existing = approvals.get(id);
    if (!existing) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    try {
      const body = await readBody(req);
      if (body.decision) existing.decision = body.decision;
      if (body.approvingOfficer !== undefined || body.decidedBy !== undefined) {
        const officer = body.approvingOfficer ?? body.decidedBy ?? null;
        existing.approvingOfficer = officer;
        existing.decidedBy = officer;
      }
      if (body.decisionTime !== undefined) existing.decisionTime = body.decisionTime;
      if (body.remarks !== undefined) existing.remarks = body.remarks;
      approvals.set(id, existing);
      const approval = toApproval(existing);
      broadcast(approvalSseClients, 'update', approval);
      sendJson(res, 200, approval);
    } catch {
      sendJson(res, 400, { error: 'Invalid JSON body' });
    }
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/reset') {
    captures.clear();
    approvals.clear();
    broadcast(sseClients, 'reset', { ok: true });
    broadcast(approvalSseClients, 'reset', { ok: true });
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`E2E test relay listening on http://0.0.0.0:${PORT}`);
  console.log('Plate captures: GET/POST /api/plate-captures, GET /api/plate-captures/stream');
  console.log('Approvals: GET/POST /api/approvals, POST /api/approvals/bulk, GET /api/approvals/stream');
});
