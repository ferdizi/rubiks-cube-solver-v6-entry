# Rubik's Cube Solver v6

[![make.fun competition](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![make.fun rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/ferdizi/rubiks-cube-solver-v6-entry/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![make.fun reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/ferdizi/rubiks-cube-solver-v6-entry/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

A general Rubik's Cube solver in a single Node file. It reads ten scrambled
cubes and writes one solution per cube, as short as it can find inside the
60-second total budget.

## How it works

Two-phase Kociemba, maximised: a collect-then-check sandwich. Phase 1 (IDA*)
collects up to 800 states in the G1 subgroup at depths 8–13, ranked by a
second-phase heuristic; phase 2 checks every collected state with an exact
IDA* in subgroup coordinates and keeps the shortest total. Six views
(3 axes × NISS), a beam-search fallback so no cube ever scores zero, and a
replay verification of every solution before it is written out.

Move cubes and the facelet parser are built in, so the program is
stdlib-only (`node:fs`, `node:path`), needs no network, no clock and no
randomness — every run is deterministic.

## Results (practice set, kit scorer)

- **Score: 683.917** — 10/10 cubes answered, lengths [16, 20, 18, 21, 19, 20, 20, 19, 21, 17]
- Wall time ~24 s (limit 60 s), two runs byte-identical
- Above the house baseline (564.967) and above the previous best v3 (681.350)

## Run it

```sh
node main.ts
```

`main.ts` reads the cubes from the competition input and writes the
solutions to `/output` (see the kit's `program/` for the exact I/O contract).
Node 22 or later, no dependencies to install.
