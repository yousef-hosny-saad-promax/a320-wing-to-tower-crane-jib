# A320 Wing-to-Tower-Crane Jib — 3D Structural Loads Simulator

Interactive 3D engineering visualization and preliminary Euler-Bernoulli cantilever-beam simulator built with **Three.js**, **TypeScript**, **React**, **Vite**, and **Chart.js**.

## Educational Concept

Demonstrates the structural equivalence between:
1. **Airbus A320-inspired Semi-Wing**: Tapered, swept airfoil cantilever fixed at the fuselage root with distributed upward aerodynamic lift, structural dead weight, fuel tank mass bays, concentrated engine/pylon load, maneuver factor (`n`), gust increments, and crosswind loads.
2. **Equivalent Horizontal Cantilever Beam**: Intermediate structural abstraction linking aerospace wings and mechanical cranes.
3. **Tower Crane Jib**: Vertical lattice tower mast, slewing ring, counter-jib with counterweights, selectable open lattice-truss or solid tapered box-girder jib, moving trolley, steel wire rope, suspended payload (`F = m·g`), lateral wind, and dynamic acceleration loads.

## Features

- **GPU-Instanced Force Vector Field**: 100–500 simultaneous color-coded 3D force arrows rendered with `THREE.InstancedMesh` and interactive click/hover inspection.
- **Real-Time Beam Solver**: Exact piecewise-linear shear force `V(y)`, bending moment `M(y)`, torsion `T(y)`, and Euler-Bernoulli deflection `w(y)` with 5 live Chart.js diagrams.
- **A320 Engineering Data Center**: CSV/JSON import, unit validation, editable spanwise station table, source document metadata registry, and strict provenance labeling (`OFFICIAL SOURCE DATA`, `USER IMPORTED DATA`, `ILLUSTRATIVE MODEL`, `CALCULATED VALUE`).
- **Load Case Comparison**: Side-by-side normalized overlay of bending moment and shear force diagrams across wing and crane scenarios.

## Running Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Run structural solver and data import unit tests:

```bash
npx --yes tsx --test src/analysis/BeamSolver.test.ts src/data/DataImporter.test.ts
```

## Disclaimer

This application is an educational visualization and preliminary 1D analytical beam simulator. All built-in baseline datasets are explicitly labeled **`ILLUSTRATIVE MODEL`** and do **not** represent certified Airbus structural loads or crane design approvals.
