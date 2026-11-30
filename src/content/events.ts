import type { EventDependency } from '../domain/types';

// The events that Screen D consequences depend on. The states are the team's
// simplified judgement, not sourced data.
export const events = {
  connectedTrucks: { label: 'Trucks send operating data', state: 'in-motion' },
  dataTrust: { label: 'Partners agree how shared data is used', state: 'adjacent' },
  haulierShare: { label: 'Competing hauliers share capacity', state: 'adjacent' },
  serviceContracts: { label: 'Hauliers sign long-term service contracts', state: 'in-motion' },
  perfTerms: { label: 'Performance terms are agreed and financed', state: 'adjacent' },
  roadRail: { label: 'Road–rail services run on freight routes', state: 'in-motion' },
  terminalCapacity: { label: 'Terminals have room for more freight', state: 'thin' },
  revenueShare: { label: 'Partners agree to share revenue', state: 'thin' },
  swapPilot: { label: 'Battery swapping is piloted for trucks', state: 'adjacent' },
  swapStandard: { label: 'Truck batteries follow one swapping standard', state: 'thin' },
  gridTerminals: { label: 'Terminals get enough grid power', state: 'thin' },
  cleanPower: { label: 'Trucks charge on low-carbon electricity', state: 'adjacent' },
  flexOffer: { label: 'Retailers offer slower delivery', state: 'adjacent' },
  flexAccept: { label: 'Consumers choose slower delivery', state: 'thin' },
  shipData: { label: 'Freight customers share shipment data', state: 'adjacent' },
  consolidate: { label: 'Hauliers combine shipments', state: 'in-motion' },
  freightContracts: {
    label: 'Customers and hauliers commit to long-term volumes',
    state: 'adjacent',
  },
  monitoring: { label: 'Trucks are monitored for preventive maintenance', state: 'in-motion' },
  takeBack: { label: 'Used trucks and parts are collected', state: 'adjacent' },
  reman: { label: 'Parts are remanufactured', state: 'in-motion' },
  batteryReturns: { label: 'Used truck batteries come back in volume', state: 'thin' },
  secondLife: { label: 'Second-life batteries are piloted as storage', state: 'adjacent' },
  recycling: { label: 'Battery materials are recovered', state: 'adjacent' },
} as const satisfies Record<string, EventDependency>;
