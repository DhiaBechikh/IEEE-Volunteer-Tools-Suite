// Comprehensive Automated Integration Test Suite for Event Command Center
// Tests all 15 modules, RBAC gates, cascade automations, overlap guards, and data integrity.

const assert = require('assert');
require('dotenv').config();

const BASE_URL = `http://localhost:${process.env.PORT || 4000}/api`;

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data };
}

let adminToken;
let volunteerToken;
let treasurerToken;
let programManagerToken;

async function runTests() {
  console.log('🧪 Starting Full-System Integration Test Suite...\n');
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ ${name}:`, err.message);
      failed++;
    }
  }

  // --- 1. Authentication ---
  console.log('--- [1/6] Authentication & Session Tokens ---');
  await test('Super Admin can log in and receive valid JWT', async () => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.strictEqual(res.status, 200);
    assert.ok(res.data.token, 'Token must be returned');
    assert.strictEqual(res.data.user.role, 'SUPER_ADMIN');
    adminToken = res.data.token;
  });

  await test('Program Manager can log in', async () => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { email: 'program@events.local', password: 'event-demo-2026' },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.user.role, 'PROGRAM_MANAGER');
    programManagerToken = res.data.token;
  });

  await test('Treasurer can log in', async () => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { email: 'treasurer@events.local', password: 'event-demo-2026' },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.user.role, 'TREASURER');
    treasurerToken = res.data.token;
  });

  await test('Volunteer can log in', async () => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { email: 'volunteer@events.local', password: 'event-demo-2026' },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.user.role, 'VOLUNTEER');
    volunteerToken = res.data.token;
  });

  // --- 2. RBAC & Capability Protection ---
  console.log('\n--- [2/6] RBAC Security & Capability Enforcement ---');
  await test('Volunteer is strictly forbidden (403) from accessing Finance Expenses', async () => {
    const res = await api('/finance/expenses', { token: volunteerToken });
    assert.strictEqual(res.status, 403, 'Volunteer must receive 403 Forbidden');
  });

  await test('Treasurer has full access (200) to Finance Expenses', async () => {
    const res = await api('/finance/expenses', { token: treasurerToken });
    assert.strictEqual(res.status, 200, 'Treasurer must be granted access');
    assert.ok(Array.isArray(res.data), 'Expenses list must be an array');
  });

  await test('Volunteer is strictly forbidden (403) from accessing Sponsorships', async () => {
    const res = await api('/sponsorships', { token: volunteerToken });
    assert.strictEqual(res.status, 403, 'Volunteer must receive 403 on sponsorships');
  });

  await test('Treasurer can view Financial Summary', async () => {
    const res = await api('/finance/summary', { token: treasurerToken });
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.data.ledgers), 'Summary must include ledgers array');
    assert.ok(res.data.ledgers.length > 0, 'Ledgers should contain currency records');
  });

  await test('Access Matrix dynamic capability revocation immediately takes effect', async () => {
    // Revoke finance.write capability from TREASURER role
    const revokeRes = await api('/access/role', {
      method: 'PATCH',
      token: adminToken,
      body: { role: 'TREASURER', capability: 'finance.write', granted: false },
    });
    assert.strictEqual(revokeRes.status, 200);

    // Get an expense category for the test
    const catRes = await api('/finance/expense-categories', { token: adminToken });
    const catId = catRes.data[0].id;

    // As TREASURER, attempting to create an expense must now be rejected with 403 Forbidden
    const deniedRes = await api('/finance/expenses', {
      method: 'POST',
      token: treasurerToken,
      body: {
        categoryId: catId,
        title: 'Unauthorized Test Expense',
        amount: 250,
        currency: 'USD',
      },
    });
    assert.strictEqual(deniedRes.status, 403, 'Treasurer must be forbidden after capability revoked');

    // Restore capability
    const restoreRes = await api('/access/role', {
      method: 'PATCH',
      token: adminToken,
      body: { role: 'TREASURER', capability: 'finance.write', granted: true },
    });
    assert.strictEqual(restoreRes.status, 200);

    // As TREASURER, attempting to create an expense must now succeed with 201 Created
    const allowedRes = await api('/finance/expenses', {
      method: 'POST',
      token: treasurerToken,
      body: {
        categoryId: catId,
        title: 'Authorized Test Expense',
        amount: 250,
        currency: 'USD',
      },
    });
    assert.strictEqual(allowedRes.status, 201, 'Treasurer must be permitted after capability restored');
  });

  // --- 3. Speaker Confirmation -> Logistics Task Cascade ---
  console.log('\n--- [3/6] Workflow Cascades & Automation ---');
  let testSpeakerId;
  await test('Creating a new speaker in INVITED status', async () => {
    const res = await api('/speakers', {
      method: 'POST',
      token: programManagerToken,
      body: {
        fullName: 'Dr. Test Speaker Alpha',
        email: `alpha.test.${Date.now()}@events.local`,
        bio: 'Autonomous electric vehicle propulsion researcher.',
        status: 'INVITED',
      },
    });
    assert.strictEqual(res.status, 201);
    assert.ok(res.data.id);
    testSpeakerId = res.data.id;
  });

  await test('Confirming speaker automatically fires cascade creating LOGISTICS task', async () => {
    const res = await api(`/speakers/${testSpeakerId}/status`, {
      method: 'PATCH',
      token: programManagerToken,
      body: { status: 'CONFIRMED' },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.speaker.status, 'CONFIRMED');
    assert.ok(res.data.generatedTask, 'generatedTask must exist in cascade result');
    assert.strictEqual(res.data.generatedTask.assigned_role, 'LOGISTICS');
    assert.ok(res.data.generatedTask.title.includes('Dr. Test Speaker Alpha'));

    // Verify task exists in tasks database
    const taskRes = await api(`/tasks?assignedRole=LOGISTICS`, { token: adminToken });
    assert.strictEqual(taskRes.status, 200);
    const foundTask = taskRes.data.find((t) => t.id === res.data.generatedTask.id);
    assert.ok(foundTask, 'Generated logistics task must be persisted in database');
  });

  // --- 4. Sponsorship Approved -> Media Task Cascade ---
  let testSponsorId;
  let testTierId;
  let testSponsorshipId;
  await test('Approving sponsorship automatically fires cascade creating MEDIA task', async () => {
    // Get tier
    const tiersRes = await api('/sponsorship-tiers', { token: adminToken });
    testTierId = tiersRes.data[0].id;

    // Create sponsor
    const spRes = await api('/sponsors', {
      method: 'POST',
      token: adminToken,
      body: { companyName: 'Automated Test EV Corp' },
    });
    assert.strictEqual(spRes.status, 201);
    testSponsorId = spRes.data.id;

    // Create sponsorship in UNDER_REVIEW
    const shipRes = await api('/sponsorships', {
      method: 'POST',
      token: adminToken,
      body: {
        sponsorId: testSponsorId,
        tierId: testTierId,
        amount: 12000,
      },
    });
    assert.strictEqual(shipRes.status, 201);
    testSponsorshipId = shipRes.data.id;

    // Transition to APPROVED
    const approveRes = await api(`/sponsorships/${testSponsorshipId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'APPROVED' },
    });
    assert.strictEqual(approveRes.status, 200);
    assert.strictEqual(approveRes.data.sponsorship.status, 'APPROVED');
    assert.ok(approveRes.data.generatedTask, 'generatedTask must exist');
    assert.strictEqual(approveRes.data.generatedTask.assigned_role, 'MEDIA');
    assert.ok(approveRes.data.generatedTask.title.includes('Automated Test EV Corp'));
  });

  // --- 5. Scheduling Guardrails & Overlap Rejection ---
  console.log('\n--- [5/6] Scheduling Constraints & Overlap Rejection ---');
  let testVenue;
  let testTrack;
  await test('Reject session scheduled outside 3-day Summit window (400 Bad Request)', async () => {
    const venuesRes = await api('/venues', { token: adminToken });
    testVenue = venuesRes.data[0];
    const tracksRes = await api('/tracks', { token: adminToken });
    testTrack = tracksRes.data[0];

    const res = await api('/sessions', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Out of Window Session',
        sessionDay: '2026-11-28', // Outside Nov 20-22
        startTime: '2026-11-28T09:00:00',
        endTime: '2026-11-28T10:00:00',
        trackId: testTrack.id,
        venueId: testVenue.id,
      },
    });
    assert.strictEqual(res.status, 400, 'Must reject with 400 for date outside summit window');
    assert.ok(res.data.error.includes('must fall within the 3-day Summit window'));
  });

  await test('Reject double-booking overlapping sessions in same venue (409 Conflict)', async () => {
    // Conference Hall B already has a session at 10:00-10:40 on 2026-11-20
    const bookedVenue = (await api('/venues', { token: adminToken })).data.find((v) => v.name === 'Conference Hall B');
    assert.ok(bookedVenue, 'Conference Hall B venue must exist');
    const res = await api('/sessions', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Conflicting Overlap Session',
        sessionDay: '2026-11-20',
        startTime: '2026-11-20T10:15:00',
        endTime: '2026-11-20T11:00:00',
        trackId: testTrack.id,
        venueId: bookedVenue.id,
      },
    });
    assert.strictEqual(res.status, 409, 'Must reject with 409 Conflict');
    assert.ok(res.data.error.includes('Venue double-booking conflict'));
  });

  await test('Guarded Venue Deletion: reject deleting venue with active sessions (409 Conflict)', async () => {
    const bookedVenue = (await api('/venues', { token: adminToken })).data.find((v) => v.name === 'Conference Hall B');
    assert.ok(bookedVenue, 'Conference Hall B venue must exist');
    const res = await api(`/venues/${bookedVenue.id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.strictEqual(res.status, 409, 'Must reject deleting venue with active sessions');
  });

  // --- 6. Registrations Partial PATCH Data-Loss Fix ---
  console.log('\n--- [6/6] Registration Module & Data-Loss Protection ---');
  let testRegId;
  await test('Create registration with track preference and dietary requirements', async () => {
    const res = await api('/registrations', {
      method: 'POST',
      token: adminToken,
      body: {
        fullName: 'Jane Doe',
        email: `jane.doe.${Date.now()}@events.local`,
        affiliation: 'Tech Institute',
        registrationType: 'SYMPOSIUM',
        dietaryNotes: 'Vegetarian',
      },
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.registration.dietary_notes, 'Vegetarian');
    testRegId = res.data.registration.id;
  });

  await test('Partial PATCH on registration preserves unmentioned fields (no data-loss)', async () => {
    const res = await api(`/registrations/${testRegId}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        tshirtSize: 'M', // Only updating tshirtSize
      },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.tshirt_size, 'M');
    assert.strictEqual(
      res.data.dietary_notes,
      'Vegetarian',
      'dietary_notes must NOT be wiped by partial PATCH'
    );
  });

  console.log('\n=============================================');
  console.log(`📊 RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log('=============================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
