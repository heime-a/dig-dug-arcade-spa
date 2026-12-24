# DIG DUG — 1982 Arcade Edition (JavaScript SPA)

An arcade-faithful, clean-room **JavaScript Single Page Application** recreation of Namco's 1982 *Dig Dug* (JP/EU Rev. 2 arcade cabinet), built with zero external runtime dependencies, native `224×288` pixel rendering at `60.606 Hz`, and a custom Web Audio **Namco 3-voice WSG** wavetable synthesizer.

## Arcade Fidelity Highlights
- **Native Hardware Geometry**: `224×288` vertical CRT framebuffer (`14×18` macro-cells of `16×16` px) locked to a `60.606 Hz` fixed-timestep simulation loop.
- **Smooth Sub-Cell Excavation**: Dual logical tunnel graph + `4×4` sub-cell dirt mask with semicircular end-caps, organic scattered soil speckles, scalloped sky-to-dirt surface crust, and 3 rotating 4-stratum earth palettes (Classic, Olive, Terracotta).
- **Exact Arcade Mechanics**:
  - Grid-aligned 4-way movement with forgiving cornering assist and slower digging speed (`+10 pts` per newly excavated cell).
  - Air pump harpoon with thin-wall piercing, tap-faster-than-hold cadence, 4-stage inflation/deflation, safe pass-through on inflated enemies, stratum depth scoring (`200–500`), and **2× horizontal Fygar bonus (`400–1000`)**.
  - Authentic rock propping rule (rocks wait indefinitely while Taizo stands directly underneath), wobbling enemy sidestep, multi-crush combos (`1000` up to `15000`), and 2-rock Bonus Vegetable spawning at center (Carrot through Galaxian Flagship & Pineapple).
  - Pooka & Fygar AI with BFS tunnel pathfinding, ghosting through solid earth, Fygar horizontal thin-wall fire breath, hurry-up alarm, and last-enemy top-left surface escape.
  - 15 unique round layouts + Rounds 16+ wave cycling, big/small round flowers, 1P & 2P alternating sessions, Attract Mode (Title, AI Demo, High Scores), 3-letter High Score entry (`localStorage`), and Virtual DIP Switches (including optional Round 256 Kill Screen).
- **Namco 3-Voice WSG Web Audio**: Quantized 32-sample 4-bit waveforms, LFSR noise, discrete `60.6 Hz` stepped pitch macros, and authentic **walk-gated main theme** (advances only while Taizo moves).

## Controls
- **Move / Dig**: `Arrow Keys` or `WASD` (plus HTML5 Gamepad & Mobile Touch D-Pad)
- **Air Pump**: `Space`, `Z`, `X`, or `J`
- **1P / 2P Start**: `1` / `2` (or `Enter`)
- **Insert Coin** *(Coin-Op DIP mode)*: `5`
- **Pause / Mute**: `P` / `M`

## Local Development & Testing
```bash
# Run headless deterministic arcade mechanics test suite
npm test

# Start local static dev server on http://localhost:4173
npm start
```
