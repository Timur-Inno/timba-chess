(() => {
  const storageKey = 'quiet-square.last-review.v1';
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {}

  let job = null;
  let rows = [];
  let index = -1;
  let mode = 'played';
  let positionOnly = null;
  const labels = {
    Brilliant: 'A strong piece sacrifice that keeps the position sound.',
    Great: 'A critical move when the other choices give up much more.',
    Tricky: 'A playable move that creates a tactical problem.',
    Best: 'Stockfish’s top move or an equally strong choice.',
    Excellent: 'Very close to the best move.',
    Good: 'A sound move with a small cost.',
    Book: 'A move in the app’s opening repertoire.',
    Inaccuracy: 'A move that gives up part of an advantage.',
    Mistake: 'A move that gives up a significant advantage.',
    Miss: 'A missed chance to gain a decisive advantage.',
    Blunder: 'A move that gives up a large advantage or allows forced mate.'
  };
  const study = new Set(['Inaccuracy', 'Mistake', 'Miss', 'Blunder', 'Missed mate', 'Allows mate']);
  const book = [
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7',
    'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4',
    'e4 e5 Nf3 Nc6 Bc4 Nf6 d3',
    'e4 e5 Nf3 Nc6 d4 exd4 Nxd4',
    'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3',
    'e4 e5 f4 exf4 Nf3',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3',
    'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4',
    'e4 c5 Nf3 e6 d4 cxd4 Nxd4',
    'e4 e6 d4 d5 Nc3 Nf6',
    'e4 e6 d4 d5 e5 c5 c3',
    'e4 c6 d4 d5 Nc3 dxe4 Nxe4',
    'e4 c6 d4 d5 e5 Bf5',
    'e4 d5 exd5 Qxd5 Nc3',
    'e4 d6 d4 Nf6 Nc3 g6',
    'd4 d5 c4 e6 Nc3 Nf6',
    'd4 d5 c4 c6 Nf3 Nf6 Nc3',
    'd4 d5 c4 dxc4 Nf3',
    'd4 d5 Nf3 Nf6 Bf4',
    'd4 d5 Bf4 Nf6 e3',
    'd4 Nf6 c4 e6 Nc3 Bb4',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6',
    'c4 e5 Nc3 Nf6',
    'c4 c5 Nc3 Nc6',
    'Nf3 d5 g3 Nf6 Bg2'
  ].map(line => ' ' + line + ' ');

  function sideName(color, human = 'w') {
    return (color || 'w') === human ? 'You' : 'Stockfish';
  }

  function notation(row) {
    return `${row.number}${row.color === 'b' ? '…' : '.'} ${row.playedSan}`;
  }

  function mount() {
    board.insertAdjacentHTML('beforebegin', `
      <section class="eval-panel" id="position-eval" aria-label="Position evaluation" hidden>
        <div class="eval-heading">
          <span>POSITION EVALUATION</span>
          <strong id="eval-lead" aria-live="polite"></strong>
        </div>
        <div class="eval-track" aria-hidden="true"><span id="eval-fill"></span><i></i></div>
        <div class="eval-sides" aria-hidden="true"><span>White</span><span>Black</span></div>
      </section>`);
    $('review').innerHTML = `
      <h3>Game review</h3>
      <p id="review-status" role="status">Stockfish compares both sides’ moves with its best alternatives.</p>
      <div class="review-actions">
        <button class="act primary" id="review-run">Analyze game</button>
        <button class="act" id="review-saved" hidden>Last review</button>
      </div>
      <section id="position-engine" aria-label="Position analysis"></section>
      <section id="review-trend" class="eval-trend" aria-label="Game advantage" hidden>
        <h4>Game advantage</h4>
        <canvas id="eval-graph" width="600" height="224" role="img" aria-label="Evaluation by move. The move list below provides the same positions."></canvas>
        <p>Above the center favors White. Below favors Black. Click the graph to jump to a move.</p>
      </section>
      <div id="review-position" hidden>
        <div class="review-actions" aria-label="Replay navigation">
          <button class="act" id="review-prev" type="button">‹ Previous</button>
          <button class="act" id="review-next" type="button">Next ›</button>
          <span class="hint" id="review-step" role="status"></span>
        </div>
        <p id="review-detail"></p>
        <div class="review-actions" aria-label="Position to display">
          <button class="act" data-review-mode="before">Before</button>
          <button class="act" data-review-mode="played">Played move</button>
          <button class="act" data-review-mode="best">Best move</button>
        </div>
        <p id="review-line"></p>
        <p id="review-reason"></p>
      </div>
      <div class="reviewlist" id="review-moves" aria-label="Analyzed moves"></div>
      <details class="hint"><summary>Move labels</summary>
        <p>Local Stockfish estimates. Special labels use patterns this app can detect.</p>
        <dl>${Object.entries(labels).map(([label, hint]) => `<dt><b>${label}</b></dt><dd>${hint}</dd>`).join('')}</dl>
      </details>`;
    $('playtab').onclick = () => showTab(false);
    $('reviewtab').onclick = () => showTab(true);
    $('review-run').onclick = () => job ? stop('Analysis stopped.') : analyze();
    $('review-prev').onclick = () => selectMove(index - 1);
    $('review-next').onclick = () => selectMove(index + 1);
    $('review-saved').hidden = !saved?.length;
    $('review-saved').onclick = () => {
      if (!saved?.length) return;
      positionOnly = null;
      rows = saved;
      showResults('Showing the last completed review.');
    };
    for (const button of $('review-position').querySelectorAll('[data-review-mode]')) {
      button.onclick = () => {
        mode = button.dataset.reviewMode;
        replay();
      };
    }
    $('eval-graph').addEventListener('click', event => {
      if (!rows.length) return;
      const chart = $('eval-graph');
      const bounds = chart.getBoundingClientRect();
      const x = ((event.clientX - bounds.left) / bounds.width) * chart.width;
      const fraction = Math.max(0, Math.min(1, (x - graphInset) / (chart.width - 2 * graphInset)));
      selectMove(Math.round(fraction * (rows.length - 1)));
    });
  }

  function showTab(open) {
    reviewOpen = open;
    $('play').style.display = open ? 'none' : 'block';
    $('review').classList.toggle('show', open);
    $('playtab').classList.toggle('on', !open);
    $('reviewtab').classList.toggle('on', open);
    $('position-eval').hidden = !open || index < 0;
    if (open && index >= 0) {
      replay();
    } else if (open && positionOnly) {
      reviewPosition = new Chess(positionOnly.fen);
      reviewPlayerColor = positionOnly.side;
      reviewMove = reviewMark = null;
      render();
    } else {
      reviewPosition = reviewMove = reviewMark = reviewPlayerColor = null;
      render();
    }
  }

  function evalText({ kind, value }) {
    if (kind === 'mate') return value > 0 ? `Mate in ${value}` : `Mated in ${-value}`;
    return (value > 0 ? '+' : '') + (value / 100).toFixed(2);
  }

  const graphInset = 22;

  function whiteScore(row, score) {
    return { kind: score.kind, value: row.color === 'b' ? -score.value : score.value };
  }

  function updateEvaluation(row) {
    const score = whiteScore(row, mode === 'played' ? row.playedScore : row.bestScore);
    const side = score.value > 0 ? 'White' : 'Black';
    let heading;
    let share;
    if (score.kind === 'mate') {
      heading = reviewPosition.isCheckmate()
        ? `${side} wins by checkmate`
        : `${side} has mate in ${Math.abs(score.value)}`;
      share = score.value > 0 ? 100 : 0;
    } else {
      heading = Math.abs(score.value) < 20
        ? `About even · ${evalText(score)}`
        : `${side} ahead · ${evalText(score)}`;
      share = 50 + 50 * Math.tanh(score.value / 270);
    }
    $('eval-lead').textContent = heading;
    $('eval-fill').style.width = `${share}%`;
    $('position-eval').hidden = !reviewOpen;
  }

  function drawGraph() {
    $('review-trend').hidden = !rows.length;
    if (!rows.length) return;
    const canvas = $('eval-graph');
    const context = canvas.getContext('2d');
    if (!context) return;
    const { width, height } = canvas;
    const center = height / 2;
    const points = rows.map((row, i) => {
      const score = whiteScore(row, row.playedScore);
      const value = score.kind === 'mate' ? Math.sign(score.value) : Math.tanh(score.value / 270);
      return {
        x: rows.length === 1 ? width / 2 : graphInset + i * (width - 2 * graphInset) / (rows.length - 1),
        y: center - value * (center - 15)
      };
    });
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#303d32';
    context.fillRect(0, 0, width, center);
    context.fillStyle = '#1d251f';
    context.fillRect(0, center, width, center);
    context.strokeStyle = '#738174';
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(0, center);
    context.lineTo(width, center);
    context.stroke();
    context.strokeStyle = '#bae4a3';
    context.lineWidth = 4;
    context.lineJoin = 'round';
    context.beginPath();
    points.forEach(({ x, y }, i) => i ? context.lineTo(x, y) : context.moveTo(x, y));
    context.stroke();
    const current = points[index];
    if (current) {
      context.strokeStyle = '#adc3ae';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(current.x, 0);
      context.lineTo(current.x, height);
      context.stroke();
      context.fillStyle = '#f3f6eb';
      context.beginPath();
      context.arc(current.x, current.y, 7, 0, 2 * Math.PI);
      context.fill();
    }
  }

  function expected(score) {
    if (score.kind === 'mate') return score.value > 0 ? 1 : 0;
    if (score.wdl) {
      const [win, draw] = score.wdl;
      return (win + draw / 2) / 1000;
    }
    return 1 / (1 + Math.exp(-score.value / 100));
  }

  const pieceValue = {p:1,n:3,b:3,r:5,q:9,k:0};
  function material(fen, color) {
    return new Chess(fen).board().flat().reduce((total, piece) => {
      if (!piece) return total;
      return total + pieceValue[piece.type] * (piece.color === color ? 1 : -1);
    }, 0);
  }

  function sacrifice(move, line) {
    if (line.length < 3) return false;
    const chess = new Chess(move.before);
    try {
      playUci(chess, line[0]);
      const reply = playUci(chess, line[1]);
      if ((pieceValue[reply.captured] || 0) < 3) return false;
      playUci(chess, line[2]);
      return material(chess.fen(), move.color) <= material(move.before, move.color) - 2;
    } catch {
      return false;
    }
  }

  function knightFork(move) {
    if (move.piece !== 'n' || move.captured) return false;
    const position = new Chess(move.after);
    const targets = position.board().flat().filter(piece => piece && piece.color !== move.color && ['k','q','r'].includes(piece.type));
    return targets.filter(piece => position.attackers(piece.square, move.color).includes(move.to)).length >= 2;
  }

  function assess(move, best, played, other, opening) {
    const bestPoints = expected(best.score);
    const playedPoints = expected(played.score);
    const sameMove = best.uci === toUci(move);
    const loss = sameMove ? 0 : Math.max(0, bestPoints - playedPoints);
    const alternative = other ? expected(other.score) : null;
    const forcedWin = best.score.kind === 'mate' && best.score.value > 0;
    const allowsMate = played.score.kind === 'mate' && played.score.value < 0;

    if (opening && loss < 0.10) return 'Book';
    if (loss <= 0.02 && playedPoints >= 0.50 && alternative !== null && alternative < 0.90 && sacrifice(move, played.line)) return 'Brilliant';
    if (sameMove && alternative !== null && playedPoints >= 0.43 && playedPoints - alternative >= 0.16) return 'Great';
    if (allowsMate && bestPoints >= 0.20) return 'Blunder';
    if ((forcedWin && playedPoints < 0.86) || (bestPoints >= 0.84 && playedPoints <= 0.62)) return 'Miss';
    if (sameMove || (loss < 0.002 && best.score.kind === played.score.kind && best.score.value === played.score.value)) return 'Best';
    if (loss < 0.02) return 'Excellent';
    if (loss < 0.10 && knightFork(move) && !knightFork(playUci(new Chess(move.before), best.uci))) return 'Tricky';
    if (loss < 0.05) return 'Good';
    if (loss < 0.10) return 'Inaccuracy';
    if (loss < 0.20) return 'Mistake';
    return 'Blunder';
  }

  function playUci(chess, uci) {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }

  function lineSan(fen, line) {
    const chess = new Chess(fen);
    const notation = [];
    for (const uci of line.slice(0, 6)) {
      try {
        notation.push(playUci(chess, uci).san);
      } catch {
        break;
      }
    }
    return notation;
  }

  function replay() {
    const row = rows[index];
    if (!row) return;
    reviewPosition = new Chess(row.fen);
    const uci = mode === 'before' ? null : mode === 'played' ? row.playedUci : row.bestUci;
    reviewMove = uci ? playUci(reviewPosition, uci) : null;
    reviewMark = mode === 'played' ? row.grade : null;
    reviewPlayerColor = row.playerColor || 'w';
    updateEvaluation(row);
    drawGraph();
    $('review-position').hidden = false;
    $('review-prev').disabled = index === 0;
    $('review-next').disabled = index >= rows.length - 1;
    $('review-step').textContent = `${index + 1} / ${rows.length}`;
    const side = row.color === 'b' ? 'Black' : 'White';
    $('review-detail').textContent = `${notation(row)} · ${sideName(row.color, row.playerColor)} · ${row.grade}. Evaluation for ${side}: ${evalText(row.playedScore)}. Best move ${row.bestSan} (${evalText(row.bestScore)}).`;
    $('review-reason').textContent = labels[row.grade] || '';
    $('review-line').textContent = row.line.length ? 'Stockfish line: ' + row.line.join(' ') : '';
    followSelectedMove();
    for (const button of $('review-position').querySelectorAll('[data-review-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.reviewMode === mode));
    }
    if (reviewOpen) render();
  }

  function selectMove(i) {
    if (!rows[i]) return;
    index = i;
    mode = 'played';
    replay();
  }

  function followSelectedMove() {
    const list = $('review-moves');
    [...list.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    const selected = list.children[index];
    if (!reviewOpen || !selected) return;
    const viewport = list.getBoundingClientRect();
    const row = selected.getBoundingClientRect();
    const top = viewport.top + list.clientTop;
    const bottom = top + list.clientHeight;
    if (row.top < top) list.scrollTop += row.top - top;
    else if (row.bottom > bottom) list.scrollTop += row.bottom - bottom;
  }

  function showResults(message) {
    $('review-status').textContent = message;
    const list = $('review-moves');
    list.replaceChildren();
    for (const [i, row] of rows.entries()) {
      const button = document.createElement('button');
      button.className = 'act review-row';
      button.title = labels[row.grade] || row.grade;
      const label = document.createElement('span');
      label.textContent = `${notation(row)} · ${sideName(row.color, row.playerColor)} · ${row.grade}`;
      button.append(moveBadge(row.grade), label);
      button.onclick = () => selectMove(i);
      list.append(button);
    }
    const firstIssue = rows.findIndex(row => study.has(row.grade));
    index = firstIssue < 0 ? 0 : firstIssue;
    mode = 'played';
    if (rows.length) {
      replay();
    } else {
      index = -1;
      $('review-position').hidden = true;
      $('position-eval').hidden = true;
      drawGraph();
      reviewPosition = reviewMove = reviewMark = reviewPlayerColor = null;
      render();
    }
  }

  function stop(message) {
    clearTimeout(job.timeout);
    job.worker.terminate();
    job = null;
    $('review-run').textContent = 'Analyze game';
    $('review-saved').disabled = false;
    showResults(message);
  }

  function analyze() {
    const history = g.history({ verbose: true });
    const human = playerColor;
    const rootFen = gameStartFen;
    if (!history.length) {
      $('review-status').textContent = 'Play a move first, or open your last review.';
      return;
    }

    let worker;
    try {
      worker = new Worker(engineUrl);
    } catch {
      $('review-status').textContent = 'Stockfish could not start.';
      return;
    }
    const current = { worker, timeout: null };
    job = current;
    positionOnly = null;
    rows = [];
    showResults('Starting Stockfish…');
    $('review-run').textContent = 'Stop analysis';
    $('review-saved').disabled = true;

    let i = 0;
    let best = null;
    let runnerUp = null;
    const linesByDepth = new Map();

    function armTimeout() {
      clearTimeout(current.timeout);
      current.timeout = setTimeout(() => {
        if (job === current) stop('Stockfish timed out. You can retry the analysis.');
      }, 15000);
    }

    function search() {
      armTimeout();
      linesByDepth.clear();
      const move = history[i];
      const moves = history.slice(0, i).map(toUci);
      $('review-status').textContent = `Analyzing ${i + 1} of ${history.length} · ${sideName(move.color, human)}`;
      worker.postMessage('setoption name MultiPV value ' + (best ? 1 : 2));
      worker.postMessage(enginePosition(rootFen, moves));
      worker.postMessage('go depth 12 nodes 150000' + (best ? ' searchmoves ' + toUci(move) : ''));
    }

    function record(played) {
      const move = history[i];
      const line = lineSan(move.before, [best.uci, ...best.line.slice(1)]);
      const playedUci = toUci(move);
      const prefix = ' ' + history.slice(0, i + 1).map(entry => entry.san).join(' ') + ' ';
      const grade = assess(move, best, played, runnerUp, rootFen === standardFen && book.some(entry => entry.startsWith(prefix)));
      rows.push({
        number: Number(move.before.split(' ')[5]),
        color: move.color,
        playerColor: human,
        fen: move.before,
        playedUci,
        playedSan: move.san,
        bestUci: best.uci,
        bestSan: line[0] || best.uci,
        bestScore: best.score,
        playedScore: played.score,
        grade,
        line
      });
      i++;
      best = null;
      runnerUp = null;
      if (i < history.length) {
        search();
        return;
      }
      saved = rows;
      let persisted = false;
      try {
        localStorage.setItem(storageKey, JSON.stringify(saved));
        persisted = true;
      } catch {}
      $('review-saved').hidden = false;
      const issues = rows.filter(row => study.has(row.grade));
      const yourIssues = issues.filter(row => row.color === human).length;
      const botIssues = issues.length - yourIssues;
      stop(`${rows.length} moves reviewed. Moves to revisit: you ${yourIssues}, Stockfish ${botIssues}. ${persisted ? 'Saved on this device.' : 'Available in this tab.'}`);
    }

    worker.onerror = () => {
      if (job === current) stop('Stockfish could not run the review.');
    };
    worker.onmessage = event => {
      if (job !== current || typeof event.data !== 'string') return;
      const line = event.data.trim();
      if (line === 'uciok') {
        worker.postMessage('setoption name Skill Level value 20');
        worker.postMessage('setoption name UCI_ShowWDL value true');
        worker.postMessage('isready');
      } else if (line === 'readyok') {
        search();
      } else if (line.startsWith('info depth ')) {
        const score = line.match(/\bscore (cp|mate) (-?\d+)\b/);
        const pv = line.match(/\bpv (.+)$/);
        if (score && pv && !/\b(?:lowerbound|upperbound)\b/.test(line)) {
          const depth = Number(line.match(/^info depth (\d+)/)?.[1]);
          const rank = Number(line.match(/\bmultipv (\d+)/)?.[1] || 1);
          const wdl = line.match(/\bwdl (\d+) (\d+) (\d+)/);
          const variations = linesByDepth.get(depth) || [];
          variations[rank - 1] = {
            score: { kind: score[1], value: Number(score[2]), wdl: wdl?.slice(1).map(Number) },
            line: pv[1].split(/\s+/)
          };
          linesByDepth.set(depth, variations);
        }
      } else if (line.startsWith('bestmove ')) {
        const uci = line.split(/\s+/)[1];
        const candidates = [...linesByDepth.keys()].sort((a, b) => b - a)
          .map(depth => linesByDepth.get(depth))
          .filter(variations => variations[0]?.line[0] === uci);
        const info = candidates[0]?.[0];
        if (!info || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
          stop('Stockfish could not evaluate this position.');
          return;
        }
        if (best) {
          record(info);
        } else {
          best = { uci, ...info };
          runnerUp = candidates[0]?.[1] || null;
          if (uci === toUci(history[i])) record(info);
          else search();
        }
      }
    };
    armTimeout();
    worker.postMessage('uci');
  }
  mount();
  showPositionReview = (fen, side) => {
    if (job) stop('Analysis stopped.');
    positionOnly = { fen, side };
    rows = [];
    showResults('Custom position. The lines below are for the side to move.');
    flip = side === 'b';
    showTab(true);
  };
})();
