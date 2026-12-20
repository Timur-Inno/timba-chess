# Timba Chess

A chess app that runs locally. Play as White or Black against four Stockfish levels, review both sides’ moves, draw board arrows, and set up custom positions to play or analyze.

## Engine

The app uses [Stockfish](https://github.com/official-stockfish/Stockfish) to play and analyze, and chess.js to enforce chess rules. Game positions and analysis stay on your device.

## Run

With Node.js installed, run `node play-local.cjs` from the repository root, then open [Timba Chess](http://127.0.0.1:8765/). No package installation is needed for this entry point.

The app bundles the single-threaded lite WebAssembly
build from [Stockfish.js v19.0.2](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2).
The [corresponding source](https://github.com/nmrugg/stockfish.js/tree/v19.0.2)
is available upstream, and the GPLv3 terms are in `engine/Copying.txt`.

Chess piece artwork credits are in `pieces/ATTRIBUTION.txt`.
