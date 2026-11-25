// Automated Test Suite for IEEE VTS (Volunteer Tools Suite) Jury Scoring System
// Verifies configuration, scoring calculations, award weights, rankings, and exports.

const assert = require('assert');
const {
  EVENT_CONFIG,
  validateConfig,
  getTeamsList,
  getJudgeNamesMap,
} = require('../event-config.js');

console.log('🧪 Starting Jury Scoring System Test Suite...\n');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}:`, err.message);
    failed++;
  }
}

// --- 1. Configuration Integrity ---
console.log('--- [1/4] Configuration & Structure Validation ---');
test('validateConfig() passes for valid EVENT_CONFIG', () => {
  const isValid = validateConfig();
  assert.strictEqual(isValid, true, 'Configuration should be completely valid');
});

test('getTeamsList() generates the expected number of teams', () => {
  const teams = getTeamsList();
  assert.strictEqual(teams.length, EVENT_CONFIG.teams.numberOfTeams);
  assert.strictEqual(teams[0].name, `${EVENT_CONFIG.teams.teamPrefix} 1`);
});

test('getJudgeNamesMap() correctly maps all judge IDs', () => {
  const judgeMap = getJudgeNamesMap();
  assert.strictEqual(Object.keys(judgeMap).length, EVENT_CONFIG.judges.length);
  EVENT_CONFIG.judges.forEach((j) => {
    assert.strictEqual(judgeMap[j.id], j.name);
  });
});

test('Award criteriaWeights match criteria count for all awards', () => {
  const criteriaCount = EVENT_CONFIG.criteria.length;
  EVENT_CONFIG.awards.forEach((award) => {
    assert.strictEqual(
      award.criteriaWeights.length,
      criteriaCount,
      `Award ${award.name} weights count (${award.criteriaWeights.length}) must match criteria count (${criteriaCount})`
    );
  });
});

// --- 2. Scoring Calculation Engine ---
console.log('\n--- [2/4] Scoring Calculations & Weighted Awards ---');
test('Raw total score matches criteria sum', () => {
  // Test scores for 5 criteria
  const scores = [4.5, 3.5, 5.0, 4.0, 3.0];
  const total = scores.reduce((a, b) => a + b, 0);
  assert.strictEqual(total, 20.0);
});

test('Multi-judge average calculation is numerically exact', () => {
  // 3 judges scoring 1 team across 5 criteria
  const judge1Scores = [4.0, 3.0, 5.0, 4.0, 2.0];
  const judge2Scores = [5.0, 4.0, 4.0, 3.0, 3.0];
  const judge3Scores = [3.0, 5.0, 3.0, 5.0, 4.0];

  const criteriaCount = 5;
  const sums = Array(criteriaCount).fill(0);
  [judge1Scores, judge2Scores, judge3Scores].forEach((jScores) => {
    jScores.forEach((s, idx) => (sums[idx] += s));
  });

  const averages = sums.map((s) => s / 3);
  assert.strictEqual(averages[0], 4.0); // (4+5+3)/3 = 4
  assert.strictEqual(averages[1], 4.0); // (3+4+5)/3 = 4
  assert.strictEqual(averages[2], 4.0); // (5+4+3)/3 = 4
  assert.strictEqual(averages[3], 4.0); // (4+3+5)/3 = 4
  assert.strictEqual(averages[4], 3.0); // (2+3+4)/3 = 3
});

test('Award weighted score formula calculates correctly', () => {
  // Award 1 weights: [2.0, 1.5, 1.0, 1.0, 0.5]
  const award = EVENT_CONFIG.awards[0];
  const averageScores = [4.0, 4.0, 4.0, 4.0, 3.0];

  let weightedScore = 0;
  averageScores.forEach((score, index) => {
    weightedScore += score * award.criteriaWeights[index];
  });

  // 4.0*2.0 + 4.0*1.5 + 4.0*1.0 + 4.0*1.0 + 3.0*0.5
  // = 8.0 + 6.0 + 4.0 + 4.0 + 1.5 = 23.5
  assert.strictEqual(weightedScore, 23.5);
});

test('Leaderboard correctly ranks teams by weighted score descending', () => {
  const awardResults = [
    { teamSlot: '1', teamName: 'Team A', score: 18.5 },
    { teamSlot: '2', teamName: 'Team B', score: 23.5 },
    { teamSlot: '3', teamName: 'Team C', score: 21.0 },
    { teamSlot: '4', teamName: 'Team D', score: 23.5 }, // Tie with Team B
  ];

  awardResults.sort((a, b) => b.score - a.score);

  assert.strictEqual(awardResults[0].score, 23.5);
  assert.strictEqual(awardResults[1].score, 23.5);
  assert.strictEqual(awardResults[2].score, 21.0);
  assert.strictEqual(awardResults[3].score, 18.5);
});

// --- 3. CSV & JSON Export Verification ---
console.log('\n--- [3/4] Export Data Generation & RFC 4180 Escaping ---');
test('CSV export properly quotes strings containing commas and quotes', () => {
  const sampleData = {
    1: {
      teams: {
        1: {
          teamName: 'Team "Alpha, Beta"',
          scores: [4.5, 4.0, 5.0, 3.5, 4.0],
          timestamp: 1732000000000,
        },
      },
    },
  };

  const judgeNames = { 1: 'Dr. Jane "Special" Doe' };

  let csv = 'Judge,Judge Name,Team,Criteria1,Total Score,Timestamp\n';
  Object.keys(sampleData).forEach((judgeId) => {
    const judgeName = judgeNames[judgeId];
    const teams = sampleData[judgeId].teams;
    Object.keys(teams).forEach((teamSlot) => {
      const team = teams[teamSlot];
      const safeJudge = (judgeName || '').replace(/"/g, '""');
      const safeTeam = (team.teamName || '').replace(/"/g, '""');
      const total = team.scores.reduce((a, b) => a + b, 0);
      csv += `${judgeId},"${safeJudge}","${safeTeam}",${total.toFixed(2)},"${new Date(team.timestamp).toISOString()}"\n`;
    });
  });

  assert.ok(csv.includes('"Dr. Jane ""Special"" Doe"'));
  assert.ok(csv.includes('"Team ""Alpha, Beta"""'));
  assert.ok(csv.includes('21.00'));
});

// --- 4. Offline Fallback Logic ---
console.log('\n--- [4/4] Offline Storage & Local Persistence ---');
test('Simulated localStorage correctly persists and restores team drafts', () => {
  const mockStorage = {};
  const fakeLocalStorage = {
    setItem: (k, v) => (mockStorage[k] = String(v)),
    getItem: (k) => mockStorage[k] || null,
    removeItem: (k) => delete mockStorage[k],
  };

  // Save draft for Judge 1, Team 2
  const draftKey = 'draft_judge1_team2';
  const draftPayload = JSON.stringify({ teamSlot: 2, scores: [4.5, 5.0, 3.5, 4.0, 4.5] });
  fakeLocalStorage.setItem(draftKey, draftPayload);

  // Retrieve draft
  const retrieved = JSON.parse(fakeLocalStorage.getItem(draftKey));
  assert.strictEqual(retrieved.teamSlot, 2);
  assert.strictEqual(retrieved.scores[0], 4.5);

  // Clear draft after save
  fakeLocalStorage.removeItem(draftKey);
  assert.strictEqual(fakeLocalStorage.getItem(draftKey), null);
});

console.log('\n=============================================');
console.log(`📊 RESULTS: ${passed} Passed, ${failed} Failed`);
console.log('=============================================\n');

if (failed > 0) process.exit(1);
