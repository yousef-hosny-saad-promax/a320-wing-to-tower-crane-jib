import { CraneLoadCaseId, WingLoadCaseId } from '../types';

export interface LoadCaseDescriptor<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
  description: string;
}

export const WING_LOAD_CASES: LoadCaseDescriptor<WingLoadCaseId>[] = [
  {
    id: 'combined',
    label: 'Combined Aircraft Loading',
    shortLabel: 'Combined',
    description: 'Lift upward, dead weight, fuel mass, engine load, and optional wind/gust together.',
  },
  {
    id: 'lift',
    label: 'Aerodynamic Lift Only',
    shortLabel: 'Aero Lift',
    description: 'Upward distributed spanwise aerodynamic lift q_L(y).',
  },
  {
    id: 'drag_thrust',
    label: 'Drag & Turbofan Thrust Balance',
    shortLabel: 'Drag/Thrust',
    description: 'Forward turbofan thrust (-Z) opposing wing profile/induced drag and fan/nacelle drag (+Z).',
  },
  {
    id: 'weight',
    label: 'Wing Structural Dead Weight',
    shortLabel: 'Dead Weight',
    description: 'Downward gravitational load of skins, spars, ribs, and internal systems.',
  },
  {
    id: 'fuel',
    label: 'Fuel Tank Distributed Loads',
    shortLabel: 'Fuel Loads',
    description: 'Downward distributed mass inside inner and outer wing tank bays.',
  },
  {
    id: 'engine',
    label: 'Engine Weight, Thrust & Fan Drag',
    shortLabel: 'Engine',
    description: 'Concentrated engine/pylon weight, forward turbofan thrust, and fan/nacelle drag.',
  },
  {
    id: 'maneuver_pos',
    label: 'Positive Maneuver (Pull-Up)',
    shortLabel: '+Maneuver',
    description: 'Scaled upward lift and inertial mass loading by user load factor n > 0.',
  },
  {
    id: 'maneuver_neg',
    label: 'Negative Maneuver (Push-Over)',
    shortLabel: '-Maneuver',
    description: 'Reversed downward lift and upward inertial mass response (n < 0).',
  },
  {
    id: 'gust',
    label: 'Incremental Gust Scenario',
    shortLabel: 'Gust Load',
    description: 'User-defined illustrative vertical and lateral gust load increment.',
  },
];

export const CRANE_LOAD_CASES: LoadCaseDescriptor<CraneLoadCaseId>[] = [
  {
    id: 'combined',
    label: 'Combined Crane Loading',
    shortLabel: 'Combined',
    description: 'Jib self-weight, trolley carriage, suspended payload, lateral wind, and dynamics.',
  },
  {
    id: 'self_weight',
    label: 'Jib Self-Weight Only',
    shortLabel: 'Self-Weight',
    description: 'Uniformly distributed structural steel dead weight along horizontal jib.',
  },
  {
    id: 'trolley_hoist',
    label: 'Trolley & Hoist Carriage',
    shortLabel: 'Trolley',
    description: 'Concentrated gravity load of trolley and hoist mechanism at slider station.',
  },
  {
    id: 'payload',
    label: 'Suspended Payload (F = m·g)',
    shortLabel: 'Payload',
    description: 'Suspended hook payload transmitted vertically through the hoist wire rope.',
  },
  {
    id: 'wind',
    label: 'Lateral Wind Loading',
    shortLabel: 'Wind Load',
    description: 'Horizontal lateral distributed wind force across the jib truss/box profile.',
  },
  {
    id: 'dynamic',
    label: 'Dynamic & Inertial Loads',
    shortLabel: 'Dynamic',
    description: 'Hoist acceleration, trolley braking, and slewing tangential inertia.',
  },
];
