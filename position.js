(() => {
  const dialog = $('setup-position');
  const editor = $('setup-board');
  const fenField = $('setup-fen');
  const error = $('setup-error');
  const turn = $('setup-turn');
  const side = $('setup-side');
  const level = $('setup-level');
  const palette = $('setup-palette');
  let pieces = new Map();
  let tool = 'wp';

  for (const [name, description] of levels) {
    const option = document.createElement('option');
    option.value = level.options.length;
    option.textContent = name;
    option.title = description;
    level.append(option);
  }

  function selectTool(code) {
    tool = code;
    for (const button of palette.children) {
      button.setAttribute('aria-pressed', String(button.dataset.piece === code));
    }
  }

  function pieceButton(code, description) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'act';
    button.dataset.piece = code;
    button.setAttribute('aria-label', description);
    button.title = description;
    if (code) {
      const image = document.createElement('img');
      image.src = 'pieces/' + code[0] + code[1].toUpperCase() + '.svg';
      image.alt = '';
      image.draggable = false;
      button.append(image);
    } else {
      button.textContent = 'Erase';
    }
    button.onclick = () => selectTool(code);
    return button;
  }

  for (const color of ['w', 'b']) {
    for (const type of ['k', 'q', 'r', 'b', 'n', 'p']) {
      palette.append(pieceButton(color + type, (color === 'w' ? 'White ' : 'Black ') + pieceNames[type]));
    }
  }
  palette.append(pieceButton('', 'Erase piece'));

  function buildFen() {
    const ranks = [];
    for (let rank = 8; rank >= 1; rank--) {
      let row = '';
      let empty = 0;
      for (const file of files) {
        const piece = pieces.get(file + rank);
        if (!piece) {
          empty++;
          continue;
        }
        if (empty) row += empty;
        empty = 0;
        row += piece[0] === 'w' ? piece[1].toUpperCase() : piece[1];
      }
      if (empty) row += empty;
      ranks.push(row);
    }
    return ranks.join('/') + ' ' + turn.value + ' - - 0 1';
  }

  function renderDraft(focusSquare) {
    editor.replaceChildren();
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 8; column++) {
        const square = files[column] + (8 - row);
        const code = pieces.get(square);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'sq ' + ((row + column) % 2 ? 'd' : 'l');
        button.setAttribute('aria-label', square + (code ? ' ' + (code[0] === 'w' ? 'white ' : 'black ') + pieceNames[code[1]] : ' empty'));
        if (code) {
          const image = document.createElement('img');
          image.className = 'pieceimg';
          image.src = 'pieces/' + code[0] + code[1].toUpperCase() + '.svg';
          image.alt = '';
          image.draggable = false;
          button.append(image);
        }
        button.onclick = () => {
          if (!tool || tool === code) pieces.delete(square);
          else pieces.set(square, tool);
          fenField.value = buildFen();
          error.textContent = '';
          renderDraft(square);
        };
        editor.append(button);
        if (square === focusSquare) button.focus();
      }
    }
  }

  function importPosition() {
    const fen = fenField.value.trim().replace(/\s+/g, ' ');
    if (fen.split(' ').length !== 6) throw new Error('Enter a complete six-field FEN.');
    const chess = new Chess(fen);
    const board = chess.board().flat().filter(Boolean);
    for (const color of ['w', 'b']) {
      const side = board.filter(piece => piece.color === color);
      if (side.length > 16 || side.filter(piece => piece.type === 'p').length > 8) {
        throw new Error('Each side can have at most 16 pieces, including at most eight pawns.');
      }
    }
    const waiting = chess.turn() === 'w' ? 'b' : 'w';
    const king = board.find(piece => piece.type === 'k' && piece.color === waiting);
    if (chess.isAttacked(king.square, chess.turn())) {
      throw new Error('The side that just moved cannot be in check.');
    }
    const rights = fen.split(' ')[2];
    for (const [flag, color, kingSquare, rookSquare] of [
      ['K', 'w', 'e1', 'h1'], ['Q', 'w', 'e1', 'a1'],
      ['k', 'b', 'e8', 'h8'], ['q', 'b', 'e8', 'a8']
    ]) {
      if (rights.includes(flag) && (chess.get(kingSquare)?.color !== color ||
          chess.get(kingSquare)?.type !== 'k' || chess.get(rookSquare)?.color !== color ||
          chess.get(rookSquare)?.type !== 'r')) {
        throw new Error('Castling rights require the king and rook on their starting squares. Set castling rights to - if neither side can castle.');
      }
    }
    return chess;
  }

  function useDraft(chess) {
    pieces = new Map(chess.board().flat().filter(Boolean).map(piece => [piece.square, piece.color + piece.type]));
    turn.value = chess.turn();
    fenField.value = chess.fen();
    error.textContent = '';
    renderDraft();
  }

  function applyDraft(action) {
    try {
      action(importPosition());
    } catch (problem) {
      error.textContent = problem.message || 'Check that the position is legal.';
    }
  }

  $('setup-open').onclick = () => {
    useDraft(reviewPosition || g);
    side.value = reviewPlayerColor || chosenColor;
    level.value = chosen;
    selectTool('wp');
    dialog.showModal();
  };
  $('setup-initial').onclick = () => useDraft(new Chess());
  $('setup-clear').onclick = () => {
    pieces.clear();
    fenField.value = buildFen();
    error.textContent = '';
    renderDraft();
  };
  $('setup-import').onclick = () => applyDraft(useDraft);
  turn.onchange = () => {
    fenField.value = buildFen();
    error.textContent = '';
  };
  $('setup-play').onclick = () => applyDraft(chess => {
    $('playtab').click();
    dialog.close();
    startGame(chess.fen(), side.value, Number(level.value));
  });
  $('setup-analyze').onclick = () => applyDraft(chess => {
    dialog.close();
    showPositionReview(chess.fen(), side.value);
  });

  const panel = $('position-engine');
  panel.innerHTML = `
    <h4>Top Stockfish lines</h4>
    <p id="position-line-status" role="status"></p>
    <ol id="position-lines"></ol>
    <label class="attack-setting"><input id="position-attacks" type="checkbox" checked> Show attacks <span>Yellow: yours · Red: opponent’s</span></label>`;
  $('position-attacks').onchange = event => {
    attacksVisible = event.target.checked;
    paintArrows();
  };

  const cache = new Map();
  let currentFen = '';
  let task = null;
  let debounce;

  function display(chess, lines) {
    const status = $('position-line-status');
    const list = $('position-lines');
    list.replaceChildren();
    const name = chess.turn() === 'w' ? 'White' : 'Black';
    if (!lines?.length) {
      status.textContent = chess.isGameOver() ? 'The position is finished.' : `${name} to move · Calculating…`;
      return;
    }
    status.textContent = `${name} to move · Scores for ${name}`;
    for (const [index, line] of lines.entries()) {
      const item = document.createElement('li');
      const label = document.createElement('strong');
      const score = line.kind === 'mate'
        ? (line.value > 0 ? 'Mate in ' : 'Mated in ') + Math.abs(line.value)
        : (line.value > 0 ? '+' : '') + (line.value / 100).toFixed(2);
      label.textContent = ['Best', '2nd best', '3rd best'][index] + ' · ' + score;
      const played = document.createElement('span');
      played.textContent = readableLine(chess.fen(), line.moves);
      item.append(label, played);
      list.append(item);
    }
  }

  function readableLine(fen, moves) {
    const chess = new Chess(fen);
    const notation = [];
    for (const uci of moves.slice(0, 8)) {
      const number = chess.moveNumber();
      const turn = chess.turn();
      try {
        const move = chess.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
        const prefix = turn === 'w' ? number + '. ' : !notation.length ? number + '… ' : '';
        notation.push(prefix + move.san);
      } catch {
        break;
      }
    }
    return notation.join(' ');
  }

  function cancelAnalysis() {
    clearTimeout(debounce);
    if (!task) return;
    clearTimeout(task.timeout);
    task.worker.terminate();
    task = null;
  }

  function search(chess, limit) {
    let worker;
    try {
      worker = new Worker(engineUrl);
    } catch {
      $('position-line-status').textContent = 'Stockfish could not start.';
      return;
    }
    const session = {worker,timeout:null};
    task = session;
    const lines = new Map();
    function finish(problem) {
      if (task !== session) return;
      cancelAnalysis();
      if (problem) {
        $('position-line-status').textContent = problem;
        return;
      }
      const depths = [...lines.keys()].sort((a,b) => b-a);
      const complete = depths.map(depth => lines.get(depth)).find(set => set.size === limit);
      const set = complete || lines.get(depths[0]);
      if (!set?.size) {
        $('position-line-status').textContent = 'Stockfish did not return a line.';
        return;
      }
      const ranked = [...set.entries()].sort((a,b) => a[0]-b[0]).map(([,line]) => line);
      cache.set(chess.fen(),ranked);
      if (cache.size > 48) cache.delete(cache.keys().next().value);
      display(chess,ranked);
    }
    worker.onerror = () => finish('Stockfish could not analyze the position.');
    worker.onmessage = event => {
      if (task !== session || typeof event.data !== 'string') return;
      const text = event.data.trim();
      if (text === 'uciok') {
        worker.postMessage('setoption name MultiPV value ' + limit);
        worker.postMessage('isready');
      } else if (text === 'readyok') {
        worker.postMessage(enginePosition(chess.fen()));
        worker.postMessage('go depth 13 nodes 220000');
      } else if (text.startsWith('bestmove ')) {
        finish();
      } else if (!/\b(?:lowerbound|upperbound)\b/.test(text)) {
        const match = text.match(/^info depth (\d+)\b.*?\bmultipv (\d+)\b.*?\bscore (cp|mate) (-?\d+)\b.*?\bpv (.+)$/);
        if (!match) return;
        const [,depth,rank,kind,value,moves] = match;
        const set = lines.get(Number(depth)) || new Map();
        set.set(Number(rank),{kind,value:Number(value),moves:moves.split(/\s+/)});
        lines.set(Number(depth),set);
      }
    };
    session.timeout = setTimeout(() => finish('Stockfish took too long on this position.'),15000);
    worker.postMessage('uci');
  }

  updatePositionAnalysis = position => {
    const fen = position?.fen() || '';
    if (fen === currentFen) return;
    currentFen = fen;
    cancelAnalysis();
    if (!position) return;
    const cached = cache.get(fen);
    display(position,cached);
    if (cached || position.isGameOver()) return;
    const chess = new Chess(fen);
    debounce = setTimeout(() => search(chess,Math.min(3,chess.moves().length)),120);
  };
})();
