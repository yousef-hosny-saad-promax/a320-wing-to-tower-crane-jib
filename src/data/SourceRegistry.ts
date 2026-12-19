import { SourceMetadata, StationDataPoint } from '../types';

/**
 * Default source registry.
 * CRITICAL DATA INTEGRITY NOTE:
 * No fabricated Airbus structural loads or certified numbers are stored here.
 * Built-in baseline curves are explicitly flagged as ILLUSTRATIVE MODEL.
 */
export const DEFAULT_SOURCES: Record<string, SourceMetadata> = {
  illustrative_wing_geo: {
    id: 'illustrative_wing_geo',
    title: 'Illustrative Single-Aisle Tapered Semi-Wing Geometry',
    issuingOrganization: 'Educational Simulator Model (Not Airbus)',
    documentReference: 'EDU-WING-GEO-001',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: 'Generic A320-class inspired (educational)',
    units: 'm',
    description:
      'Synthetic tapered, swept semi-wing planform and airfoil cross-section used purely for educational visualization of cantilever load paths. Not official Airbus dimensional data.',
    provenance: 'ILLUSTRATIVE MODEL',
  },
  illustrative_wing_lift: {
    id: 'illustrative_wing_lift',
    title: 'Illustrative Spanwise Aerodynamic Lift Distribution',
    issuingOrganization: 'Educational Simulator Model (Not Airbus)',
    documentReference: 'EDU-AERO-LIFT-001',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: 'Generic A320-class inspired (educational)',
    units: 'N/m',
    description:
      'Analytical elliptical, uniform, or editable tabulated lift distribution q_L(y). Does NOT represent certified Airbus aerodynamic flight-loads documentation.',
    provenance: 'ILLUSTRATIVE MODEL',
  },
  illustrative_wing_weight: {
    id: 'illustrative_wing_weight',
    title: 'Illustrative Wing Structural Dead-Weight Model',
    issuingOrganization: 'Educational Simulator Model (Not Airbus)',
    documentReference: 'EDU-STR-DEAD-001',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: 'Generic A320-class inspired (educational)',
    units: 'N/m',
    description:
      'Tapered distributed gravity load representing approximate skin, spar, rib, and systems mass for educational cantilever equilibrium demonstrations.',
    provenance: 'ILLUSTRATIVE MODEL',
  },
  illustrative_wing_fuel: {
    id: 'illustrative_wing_fuel',
    title: 'Illustrative Inner/Outer Wing Fuel Tank Model',
    issuingOrganization: 'Educational Simulator Model (Not Airbus)',
    documentReference: 'EDU-FUEL-DIST-001',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: 'Generic A320-class inspired (educational)',
    units: 'N/m',
    description:
      'Distributed mass across representative inner and outer tank span regions to show wing bending relief opposing upward lift.',
    provenance: 'ILLUSTRATIVE MODEL',
  },
  illustrative_wing_engine: {
    id: 'illustrative_wing_engine',
    title: 'Illustrative Under-Wing Engine & Pylon Concentrated Load',
    issuingOrganization: 'Educational Simulator Model (Not Airbus)',
    documentReference: 'EDU-ENG-CONC-001',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: 'Generic A320-class inspired (educational)',
    units: 'kg / N / N·m',
    description:
      'Point gravity/inertial load applied forward of the elastic axis to illustrate shear step discontinuities and torsional relief.',
    provenance: 'ILLUSTRATIVE MODEL',
  },
  illustrative_wing_drag: {
    id: 'illustrative_wing_drag',
    title: 'Illustrative Wing & Turbofan Nacelle Drag Model',
    issuingOrganization: 'Educational Simulator Model (Not Airbus)',
    documentReference: 'EDU-AERO-DRAG-001',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: 'Generic A320-class inspired (educational)',
    units: 'N/m / N',
    description:
      'Distributed aft (+Z) wing profile + induced drag and concentrated turbofan fan/ram inlet and nacelle external drag opposing forward thrust.',
    provenance: 'ILLUSTRATIVE MODEL',
  },
  illustrative_wing_thrust: {
    id: 'illustrative_wing_thrust',
    title: 'Illustrative Turbofan Net Thrust Vector',
    issuingOrganization: 'Educational Simulator Model (Not Airbus)',
    documentReference: 'EDU-ENG-THRUST-001',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: 'Generic high-bypass turbofan (educational)',
    units: 'N',
    description:
      'Forward (-Z) propulsive thrust applied at the engine centerline inside the nacelle. Illustrative cruise/takeoff educational range; not certified engine deck data.',
    provenance: 'ILLUSTRATIVE MODEL',
  },
  illustrative_wing_dynamic: {
    id: 'illustrative_wing_dynamic',
    title: 'Illustrative Maneuver & Gust Incremental Load Scenario',
    issuingOrganization: 'Educational Simulator Model (Not Airbus)',
    documentReference: 'EDU-MAN-GUST-001',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: 'Generic A320-class inspired (educational)',
    units: 'g / N/m',
    description:
      'User-adjustable load factor (n) and incremental gust profile. Not derived from certified aircraft CS-25 / FAR-25 load envelopes.',
    provenance: 'ILLUSTRATIVE MODEL',
  },
  illustrative_crane_model: {
    id: 'illustrative_crane_model',
    title: 'Illustrative Horizontal Tower Crane Jib Structural Model',
    issuingOrganization: 'Educational Simulator Model',
    documentReference: 'EDU-CRANE-JIB-001',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: 'Generic horizontal saddle-jib tower crane',
    units: 'm / kg / N / N/m',
    description:
      'Simplified cantilever jib representation supporting self-weight, moving trolley, suspended payload (F = m·g), lateral wind, and dynamic acceleration factors.',
    provenance: 'ILLUSTRATIVE MODEL',
  },
  calculated_solver: {
    id: 'calculated_solver',
    title: 'Euler-Bernoulli Cantilever Beam Solver Output',
    issuingOrganization: 'Built-in Numerical Integration Engine',
    documentReference: 'CALC-EB-BEAM-01',
    revisionNumber: '1.0',
    revisionDate: '2026-01-01',
    variant: '1D Simplified Cantilever Approximation',
    units: 'N, N·m, m, Pa',
    description:
      'Values computed by numerical integration of applied distributed and concentrated loads: shear V(y), bending moment M(y), torsion T(y), deflection w(y), and root reaction.',
    provenance: 'CALCULATED VALUE',
  },
};

/**
 * Editable default tabulated illustrative station dataset for a 15.5 m semi-wing.
 */
export const DEFAULT_TABULATED_WING_ROWS: StationDataPoint[] = [
  { stationM: 0.0, liftNpm: 46000, weightNpm: 10500, fuelNpm: 11200, windNpm: 0 },
  { stationM: 1.5, liftNpm: 45200, weightNpm: 9600, fuelNpm: 10800, windNpm: 0 },
  { stationM: 3.0, liftNpm: 43400, weightNpm: 8700, fuelNpm: 9800, windNpm: 0 },
  { stationM: 4.5, liftNpm: 41000, weightNpm: 7600, fuelNpm: 8400, windNpm: 0 },
  { stationM: 6.0, liftNpm: 38200, weightNpm: 6500, fuelNpm: 6900, windNpm: 0 },
  { stationM: 7.5, liftNpm: 34800, weightNpm: 5500, fuelNpm: 5400, windNpm: 0 },
  { stationM: 9.0, liftNpm: 30600, weightNpm: 4600, fuelNpm: 3800, windNpm: 0 },
  { stationM: 10.5, liftNpm: 25600, weightNpm: 3700, fuelNpm: 2400, windNpm: 0 },
  { stationM: 12.0, liftNpm: 19800, weightNpm: 2800, fuelNpm: 1100, windNpm: 0 },
  { stationM: 13.5, liftNpm: 13200, weightNpm: 2000, fuelNpm: 0, windNpm: 0 },
  { stationM: 14.5, liftNpm: 8200, weightNpm: 1500, fuelNpm: 0, windNpm: 0 },
  { stationM: 15.5, liftNpm: 1800, weightNpm: 1000, fuelNpm: 0, windNpm: 0 },
];

export const SAMPLE_CSV_TEMPLATE = `station_m,lift_npm,weight_npm,fuel_npm,wind_npm
0.0,48000,11000,12000,500
2.0,46000,9800,10800,520
4.0,42500,8200,8900,560
6.0,37800,6800,7000,610
8.0,32000,5400,4800,670
10.0,25500,4200,2600,720
12.0,18500,3000,800,780
14.0,10500,1900,0,820
15.5,2000,1100,0,850`;
