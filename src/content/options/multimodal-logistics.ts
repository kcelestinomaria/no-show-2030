import type { Option } from '../../domain/types';
import { events } from '../events';

export const multimodalLogistics: Option = {
  id: 'multimodal-logistics',
  title: 'Multimodal Logistics',
  focus: 'Expanding Scania’s Industry Boundaries',
  summary:
    'Scania collaborates with other transport modes to provide integrated logistics services, combining road transport with rail or waterways. Battery-swapping services for electric trucks can become part of this integrated solution.',
  actions: [
    {
      id: 'road-rail',
      title: 'Integrated Road–Rail Logistics',
      description:
        'Partners with railway operators and logistics companies to combine trucks for first- and last-mile delivery with rail for long-distance transport.',
      actors: [
        {
          actorId: 'scania',
          role: 'Brings the partners together and supplies trucks for the road legs.',
        },
        { actorId: 'railway-operators', role: 'Carry freight over long distances.' },
        { actorId: 'hauliers', role: 'Carry freight to and from the terminals.' },
        { actorId: 'logistics-companies', role: 'Plan the whole journey across road and rail.' },
        { actorId: 'freight-customers', role: 'Move their goods through the combined service.' },
        { actorId: 'terminal-operators', role: 'Transfer freight between trucks and trains.' },
      ],
      relationships: [
        {
          from: 'scania',
          to: 'railway-operators',
          label: 'collaborates with',
          direction: 'two-way',
        },
        {
          from: 'railway-operators',
          to: 'logistics-chain',
          label: 'provide long-distance transport',
          direction: 'one-way',
        },
        {
          from: 'hauliers',
          to: 'freight-customers',
          label: 'provide first- and last-mile delivery',
          direction: 'one-way',
          changes: 'hauliers-carry-freight',
        },
        {
          from: 'logistics-companies',
          to: 'transport-partners',
          label: 'coordinate road and rail transport',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'road-rail-economic',
          category: 'economic',
          text: 'New integrated logistics revenue and potential transport cost savings for customers.',
          dependsOn: [events.roadRail, events.revenueShare],
        },
        {
          id: 'road-rail-environmental',
          category: 'environmental',
          text: 'Potential reductions in long-distance road freight activity and emissions.',
          dependsOn: [events.roadRail, events.terminalCapacity],
        },
        {
          id: 'road-rail-system',
          category: 'system',
          text: 'Scania expands from truck manufacturing into integrated logistics.',
          dependsOn: [events.revenueShare],
        },
        {
          id: 'road-rail-risk',
          category: 'risk',
          text: 'Infrastructure constraints, coordination complexity, and conflicts over revenue sharing.',
          dependsOn: [events.terminalCapacity, events.revenueShare],
        },
      ],
      beneficiaries: [
        'Freight customers, through possible savings',
        'Railway and terminal operators, through more freight',
      ],
      unintendedEffects: [
        'Long-haul hauliers may lose work',
        'Road traffic may concentrate around terminals',
      ],
    },
    {
      id: 'battery-swapping',
      title: 'Battery-Swapping Services at Railway Terminals',
      description:
        'Provides battery production and swapping solutions in collaboration with railway operators, allowing electric trucks to exchange depleted batteries for charged ones at designated terminals.',
      actors: [
        { actorId: 'scania', role: 'Supplies the batteries and the swapping technology.' },
        { actorId: 'railway-operators', role: 'Provide space at their terminals.' },
        { actorId: 'hauliers', role: 'Run electric trucks and pay for swaps.' },
        { actorId: 'drivers', role: 'Swap batteries during their routes.' },
        { actorId: 'battery-suppliers', role: 'Make the batteries and cells.' },
        { actorId: 'energy-providers', role: 'Supply the electricity for charging.' },
        { actorId: 'terminal-operators', role: 'Run the swapping sites day to day.' },
      ],
      relationships: [
        {
          from: 'scania',
          to: 'swapping-facilities',
          label: 'supplies batteries and swapping technology',
          direction: 'one-way',
        },
        {
          from: 'railway-operators',
          to: 'swapping-facilities',
          label: 'provide terminal locations',
          direction: 'one-way',
        },
        {
          from: 'energy-providers',
          to: 'swapping-facilities',
          label: 'supply electricity',
          direction: 'one-way',
          changes: 'energy-supply',
        },
        {
          from: 'swapping-facilities',
          to: 'hauliers',
          label: 'provide charged batteries',
          direction: 'one-way',
        },
        {
          from: 'hauliers',
          to: 'logistics-chain',
          label: 'use electric trucks for road transport',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'battery-swapping-economic',
          category: 'economic',
          text: 'Potential revenue from battery services, leasing, and swapping operations; reduced charging-related downtime for hauliers.',
          dependsOn: [events.swapPilot, events.swapStandard],
        },
        {
          id: 'battery-swapping-environmental',
          category: 'environmental',
          text: 'May support electric truck adoption and reduce operational emissions compared with diesel trucks, depending on electricity sources and battery lifecycle impacts.',
          dependsOn: [events.swapPilot, events.cleanPower],
        },
        {
          id: 'battery-swapping-system',
          category: 'system',
          text: 'Connects the road freight, railway, and energy systems. Railway terminals become potential energy-service hubs.',
          dependsOn: [events.gridTerminals],
        },
        {
          id: 'battery-swapping-risk',
          category: 'risk',
          text: 'High investment, battery standardisation, battery ownership, electricity capacity, and coordination of swapping operations.',
          dependsOn: [events.swapStandard, events.gridTerminals],
        },
      ],
      beneficiaries: [
        'Hauliers, through less charging downtime',
        'Terminal operators and energy providers, through new business',
      ],
      unintendedEffects: [
        'Spare batteries raise the demand for raw materials',
        'A single standard may lock others out',
      ],
    },
    {
      id: 'shared-logistics',
      title: 'Shared Integrated Logistics Services',
      description:
        'Develops integrated logistics services and shared revenue models with railway operators, hauliers, and logistics companies.',
      actors: [
        { actorId: 'scania', role: 'Designs the joint service and shares its revenue.' },
        { actorId: 'railway-operators', role: 'Provide the rail leg as a partner.' },
        { actorId: 'waterway-operators', role: 'Provide the waterway leg as a partner.' },
        { actorId: 'hauliers', role: 'Provide the road leg as a partner.' },
        { actorId: 'logistics-companies', role: 'Coordinate the transport modes.' },
        { actorId: 'freight-customers', role: 'Buy one combined service.' },
      ],
      relationships: [
        {
          from: 'scania',
          to: 'transport-partners',
          label: 'establishes service partnerships',
          direction: 'two-way',
        },
        {
          from: 'logistics-companies',
          to: 'hauliers',
          label: 'coordinate integrated transport',
          direction: 'one-way',
        },
        {
          from: 'logistics-companies',
          to: 'railway-operators',
          label: 'coordinate integrated transport',
          direction: 'one-way',
        },
        {
          from: 'freight-customers',
          to: 'scania',
          label: 'purchase integrated logistics services',
          direction: 'one-way',
        },
        {
          from: 'freight-customers',
          to: 'transport-partners',
          label: 'purchase integrated logistics services',
          direction: 'one-way',
        },
        {
          from: 'scania',
          to: 'transport-partners',
          label: 'shares revenue and responsibilities',
          direction: 'two-way',
        },
      ],
      consequences: [
        {
          id: 'shared-logistics-economic',
          category: 'economic',
          text: 'New service revenue for Scania and shared business opportunities for partners.',
          dependsOn: [events.revenueShare],
        },
        {
          id: 'shared-logistics-environmental',
          category: 'environmental',
          text: 'More efficient combinations of transport modes may reduce transport emissions.',
          dependsOn: [events.roadRail],
        },
        {
          id: 'shared-logistics-system',
          category: 'system',
          text: 'Scania becomes a participant in a wider logistics value chain.',
          dependsOn: [events.revenueShare, events.roadRail],
        },
        {
          id: 'shared-logistics-risk',
          category: 'risk',
          text: 'Complex contracts, unclear responsibilities, and disagreements over revenue distribution.',
          dependsOn: [events.revenueShare],
        },
      ],
      beneficiaries: [
        'Transport partners, through shared business',
        'Freight customers, through one point of contact',
      ],
      unintendedEffects: [
        'Smaller partners may have little say',
        'It may be unclear who answers for a failed delivery',
      ],
    },
  ],
};
