import { fetchHealth, fetchScoreById, fetchScores, submitScore } from './api.js';

const TOTAL_ROUNDS = 5;
const MIN_DELAY_MS = 1300;
const MAX_DELAY_MS = 3800;
const COUNTDOWN_STEP_MS = 550;
const EARLY_COOLDOWN_MS = 1000;
const BETWEEN_ROUND_MS = 850;
const PERSONAL_BEST_STORAGE_KEY = 'neonpulse_personal_best_ms';
const PLAYER_NAME_STORAGE_KEY = 'neonpulse_player_name';
const NAME_PATTERN = /^[a-zA-Z0-9 _-]+$/;

const dom = {
  apiStatusDot: document.getElementById('apiStatusDot'),
  apiStatusText: document.getElementById('apiStatusText'),
  gameConfigForm: document.getElementById('gameConfigForm'),
  playerNameInput: document.getElementById('playerNameInput'),
  startBtn: document.getElementById('startBtn'),
  nameError: document.getElementById('nameError'),
  hudRound: document.getElementById('hudRound'),
  hudLast: document.getElementById('hudLast'),
  hudRunBest: document.getElementById('hudRunBest'),
  hudPersonalBest: document.getElementById('hudPersonalBest'),
  roundsTrack: document.getElementById('roundsTrack'),
  arena: document.getElementById('arena'),
  arenaKicker: document.getElementById('arenaKicker'),
  arenaTitle: document.getElementById('arenaTitle'),
  arenaSubtitle: document.getElementById('arenaSubtitle'),
  runSummary: document.getElementById('runSummary'),
  summaryAvg: document.getElementById('summaryAvg'),
  summaryBest: document.getElementById('summaryBest'),
  summaryEarly: document.getElementById('summaryEarly'),
  submitScoreBtn: document.getElementById('submitScoreBtn'),
  playAgainBtn: document.getElementById('playAgainBtn'),
  submitFeedback: document.getElementById('submitFeedback'),
  refreshBoardBtn: document.getElementById('refreshBoardBtn'),
  searchInput: document.getElementById('searchInput'),
  sortSelect: document.getElementById('sortSelect'),
  leaderboardBody: document.getElementById('leaderboardBody'),
  scoreInspector: document.getElementById('scoreInspector'),
  inspectorTitle: document.getElementById('inspectorTitle'),
  inspectorBody: document.getElementById('inspectorBody'),
  closeInspectorBtn: document.getElementById('closeInspectorBtn')
};

const state = {
  phase: 'idle', // idle | countdown | waiting | ready | early | between | finished
  playerName: '',
  currentRound: 0,
  roundTimes: [],
  earlyClicks: 0,
  roundStartTimestamp: 0,
  personalBestMs: loadPersonalBest(),
  activeTimerId: null,
  isSubmitting: false,
  hasSubmittedRun: false,
  searchDebounceId: null
};

function loadPersonalBest() {
  const raw = localStorage.getItem(PERSONAL_BEST_STORAGE_KEY);
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function savePersonalBest(ms) {
  state.personalBestMs = ms;
  localStorage.setItem(PERSONAL_BEST_STORAGE_KEY, String(ms));
}

function clearPendingTimer() {
  if (state.activeTimerId !== null) {
    clearTimeout(state.activeTimerId);
    state.activeTimerId = null;
  }
}

function validateNameInput() {
  const trimmed = dom.playerNameInput.value.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2 || trimmed.length > 24) {
    dom.nameError.textContent = 'Pilot tag must be 2 to 24 characters.';
    return null;
  }
  if (!NAME_PATTERN.test(trimmed)) {
    dom.nameError.textContent = 'Use only letters, numbers, spaces, hyphens, or underscores.';
    return null;
  }
  dom.nameError.textContent = '';
  return trimmed;
}

function setArenaState(phase, kicker, title, subtitle) {
  state.phase = phase;
  dom.arena.className = `arena state-${phase}`;
  dom.arenaKicker.textContent = kicker;
  dom.arenaTitle.textContent = title;
  dom.arenaSubtitle.textContent = subtitle;
}

function updateHud() {
  const completedCount = state.roundTimes.length;
  const activeRound =
    state.phase === 'idle'
      ? 0
      : state.phase === 'finished'
        ? TOTAL_ROUNDS
        : Math.min(state.currentRound, TOTAL_ROUNDS);

  dom.hudRound.textContent = `${activeRound} / ${TOTAL_ROUNDS}`;

  if (completedCount > 0) {
    const last = state.roundTimes[completedCount - 1];
    const runBest = Math.min(...state.roundTimes);
    dom.hudLast.textContent = `${last} ms`;
    dom.hudRunBest.textContent = `${runBest} ms`;
  } else {
    dom.hudLast.textContent = '-- ms';
    dom.hudRunBest.textContent = '-- ms';
  }

  dom.hudPersonalBest.textContent =
    state.personalBestMs !== null ? `${state.personalBestMs} ms` : '-- ms';

  const chips = dom.roundsTrack.querySelectorAll('.round-chip');
  chips.forEach((chip, index) => {
    const roundNumber = index + 1;
    const valueEl = chip.querySelector('strong');
    const recorded = state.roundTimes[index];

    chip.classList.remove('active', 'completed');
    if (recorded !== undefined) {
      chip.classList.add('completed');
      valueEl.textContent = `${recorded}ms`;
    } else {
      valueEl.textContent = '--';
      if (state.phase !== 'idle' && state.phase !== 'finished' && roundNumber === state.currentRound) {
        chip.classList.add('active');
      }
    }
  });
}

function startNewGame() {
  const validName = validateNameInput();
  if (!validName) {
    dom.playerNameInput.focus();
    return;
  }

  clearPendingTimer();
  state.playerName = validName;
  localStorage.setItem(PLAYER_NAME_STORAGE_KEY, validName);

  state.currentRound = 1;
  state.roundTimes = [];
  state.earlyClicks = 0;
  state.isSubmitting = false;
  state.hasSubmittedRun = false;

  dom.runSummary.classList.add('hidden');
  dom.submitFeedback.textContent = '';
  dom.submitFeedback.className = 'submit-feedback';
  dom.submitScoreBtn.disabled = false;
  dom.submitScoreBtn.textContent = 'Submit Score';
  dom.startBtn.textContent = 'Restart';
  dom.playerNameInput.disabled = true;

  runCountdown(3);
}

function runCountdown(step) {
  updateHud();
  if (step > 0) {
    setArenaState(
      'countdown',
      'LOCK IN',
      String(step),
      `Get ready, ${state.playerName}. Round 1 starts after countdown...`
    );
    state.activeTimerId = setTimeout(() => runCountdown(step - 1), COUNTDOWN_STEP_MS);
    return;
  }
  armRound();
}

function armRound() {
  updateHud();
  const delayMs =
    Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS + 1)) + MIN_DELAY_MS;

  setArenaState(
    'waiting',
    `ROUND ${state.currentRound} OF ${TOTAL_ROUNDS}`,
    'HOLD STEADY...',
    'Wait for the neon cyan pulse. Clicking early resets this round.'
  );

  state.activeTimerId = setTimeout(() => {
    state.roundStartTimestamp = performance.now();
    setArenaState(
      'ready',
      `ROUND ${state.currentRound} OF ${TOTAL_ROUNDS}`,
      'STRIKE NOW!',
      'Click, tap, or press Space / Enter!'
    );
  }, delayMs);
}

function handleEarlyTrigger() {
  clearPendingTimer();
  state.earlyClicks += 1;
  setArenaState(
    'early',
    'FALSE START',
    'TOO EARLY!',
    'Hold your nerve until the signal flashes cyan. Re-arming round...'
  );
  state.activeTimerId = setTimeout(() => {
    armRound();
  }, EARLY_COOLDOWN_MS);
}

function handleValidHit() {
  const elapsed = Math.max(1, Math.round(performance.now() - state.roundStartTimestamp));
  state.roundTimes.push(elapsed);

  if (state.personalBestMs === null || elapsed < state.personalBestMs) {
    savePersonalBest(elapsed);
  }

  updateHud();

  if (state.currentRound < TOTAL_ROUNDS) {
    const finishedRound = state.currentRound;
    state.currentRound += 1;
    setArenaState(
      'between',
      `ROUND ${finishedRound} LOCKED`,
      `${elapsed} ms`,
      `Advancing to Round ${state.currentRound} of ${TOTAL_ROUNDS}...`
    );
    state.activeTimerId = setTimeout(() => {
      armRound();
    }, BETWEEN_ROUND_MS);
    return;
  }

  finishGame();
}

function finishGame() {
  clearPendingTimer();
  const sum = state.roundTimes.reduce((acc, ms) => acc + ms, 0);
  const avg = Math.round(sum / state.roundTimes.length);
  const best = Math.min(...state.roundTimes);

  dom.playerNameInput.disabled = false;
  dom.startBtn.textContent = 'Start Game';

  setArenaState(
    'finished',
    'SPRINT COMPLETE',
    `${avg} ms AVG`,
    `Best single reaction: ${best} ms. Submit your verified 5-round run to the leaderboard!`
  );

  dom.summaryAvg.textContent = `${avg} ms`;
  dom.summaryBest.textContent = `${best} ms`;
  dom.summaryEarly.textContent = String(state.earlyClicks);
  dom.runSummary.classList.remove('hidden');

  updateHud();
}

function handleArenaTrigger() {
  if (state.phase === 'waiting') {
    handleEarlyTrigger();
    return;
  }
  if (state.phase === 'ready') {
    handleValidHit();
  }
}

async function handleSubmitScore() {
  if (state.phase !== 'finished' || state.isSubmitting || state.hasSubmittedRun) {
    return;
  }

  if (state.roundTimes.length !== TOTAL_ROUNDS) {
    return;
  }

  const sum = state.roundTimes.reduce((acc, ms) => acc + ms, 0);
  const avgReactionMs = Math.round(sum / TOTAL_ROUNDS);
  const bestReactionMs = Math.min(...state.roundTimes);

  state.isSubmitting = true;
  dom.submitScoreBtn.disabled = true;
  dom.submitScoreBtn.textContent = 'Submitting...';
  dom.submitFeedback.textContent = 'Validating and saving score...';
  dom.submitFeedback.className = 'submit-feedback';

  try {
    const response = await submitScore({
      playerName: state.playerName,
      roundTimes: state.roundTimes,
      avgReactionMs,
      bestReactionMs
    });

    state.hasSubmittedRun = true;
    dom.submitScoreBtn.textContent = 'Submitted ✓';
    dom.submitFeedback.textContent = `Saved to leaderboard (Run #${response.data.id}).`;
    dom.submitFeedback.className = 'submit-feedback success';
    await refreshLeaderboard();
  } catch (error) {
    dom.submitScoreBtn.disabled = false;
    dom.submitScoreBtn.textContent = 'Submit Score';
    dom.submitFeedback.textContent = error.message || 'Could not submit score.';
    dom.submitFeedback.className = 'submit-feedback error';
  } finally {
    state.isSubmitting = false;
  }
}

function formatTimestamp(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '--';
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function renderLeaderboard(scores) {
  dom.leaderboardBody.innerHTML = '';

  if (!scores || scores.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 5;
    cell.className = 'empty-cell';
    cell.textContent = 'No scores match your filter yet. Be the first!';
    row.appendChild(cell);
    dom.leaderboardBody.appendChild(row);
    return;
  }

  scores.forEach((score, index) => {
    const tr = document.createElement('tr');
    tr.dataset.scoreId = String(score.id);
    tr.title = 'Click to inspect 5-round breakdown';

    const rankTd = document.createElement('td');
    const badge = document.createElement('span');
    const rank = index + 1;
    badge.className = `rank-badge ${rank <= 3 ? `rank-${rank}` : ''}`.trim();
    badge.textContent = String(rank);
    rankTd.appendChild(badge);

    const nameTd = document.createElement('td');
    nameTd.textContent = score.playerName;

    const avgTd = document.createElement('td');
    avgTd.className = 'mono accent-cyan';
    avgTd.textContent = `${score.avgReactionMs} ms`;

    const bestTd = document.createElement('td');
    bestTd.className = 'mono accent-purple';
    bestTd.textContent = `${score.bestReactionMs} ms`;

    const dateTd = document.createElement('td');
    dateTd.textContent = formatTimestamp(score.createdAt);

    tr.append(rankTd, nameTd, avgTd, bestTd, dateTd);
    tr.addEventListener('click', () => inspectScore(score.id));
    dom.leaderboardBody.appendChild(tr);
  });
}

async function inspectScore(id) {
  try {
    const response = await fetchScoreById(id);
    const score = response.data;
    dom.inspectorTitle.textContent = `Run #${score.id} — ${score.playerName}`;
    dom.inspectorBody.innerHTML = '';

    const summaryLine = document.createElement('div');
    summaryLine.textContent = `Average: ${score.avgReactionMs} ms | Best: ${score.bestReactionMs} ms | Recorded: ${formatTimestamp(score.createdAt)}`;
    dom.inspectorBody.appendChild(summaryLine);

    if (Array.isArray(score.roundTimes) && score.roundTimes.length > 0) {
      const pills = document.createElement('div');
      pills.className = 'round-pills';
      score.roundTimes.forEach((ms, idx) => {
        const pill = document.createElement('span');
        pill.textContent = `R${idx + 1}: ${ms} ms`;
        pills.appendChild(pill);
      });
      dom.inspectorBody.appendChild(pills);
    }

    dom.scoreInspector.classList.remove('hidden');
  } catch (error) {
    dom.inspectorTitle.textContent = 'Run Details';
    dom.inspectorBody.textContent = error.message;
    dom.scoreInspector.classList.remove('hidden');
  }
}

async function refreshLeaderboard() {
  try {
    const search = dom.searchInput.value.trim();
    const sort = dom.sortSelect.value;
    const response = await fetchScores({ search, sort, limit: 10 });
    renderLeaderboard(response.data);
  } catch (error) {
    dom.leaderboardBody.innerHTML = '';
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 5;
    cell.className = 'empty-cell';
    cell.textContent = `Failed to load scores: ${error.message}`;
    row.appendChild(cell);
    dom.leaderboardBody.appendChild(row);
  }
}

async function checkApiStatus() {
  try {
    const health = await fetchHealth();
    if (health.status === 'ok') {
      dom.apiStatusDot.className = 'status-dot online';
      dom.apiStatusText.textContent = 'API & SQLite Online';
      return;
    }
    throw new Error('Unexpected status');
  } catch {
    dom.apiStatusDot.className = 'status-dot offline';
    dom.apiStatusText.textContent = 'API Offline';
  }
}

function bindEvents() {
  dom.gameConfigForm.addEventListener('submit', (event) => {
    event.preventDefault();
    startNewGame();
  });

  dom.playerNameInput.addEventListener('input', () => {
    if (dom.nameError.textContent) {
      validateNameInput();
    }
  });

  dom.arena.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0) {
      return;
    }
    event.preventDefault();
    handleArenaTrigger();
  });

  document.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code !== 'Space' && event.code !== 'Enter') return;

    const target = event.target;
    const isInput =
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLButtonElement;

    if (state.phase === 'waiting' || state.phase === 'ready') {
      event.preventDefault();
      handleArenaTrigger();
      return;
    }

    if (isInput) return;

    if (state.phase === 'idle' || state.phase === 'finished') {
      event.preventDefault();
      startNewGame();
    }
  });

  dom.submitScoreBtn.addEventListener('click', handleSubmitScore);
  dom.playAgainBtn.addEventListener('click', startNewGame);
  dom.refreshBoardBtn.addEventListener('click', refreshLeaderboard);

  dom.sortSelect.addEventListener('change', refreshLeaderboard);
  dom.searchInput.addEventListener('input', () => {
    clearTimeout(state.searchDebounceId);
    state.searchDebounceId = setTimeout(refreshLeaderboard, 220);
  });

  dom.closeInspectorBtn.addEventListener('click', () => {
    dom.scoreInspector.classList.add('hidden');
  });
}

function init() {
  const savedName = localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
  if (savedName) {
    dom.playerNameInput.value = savedName;
  }

  updateHud();
  bindEvents();
  checkApiStatus();
  refreshLeaderboard();
}

init();
