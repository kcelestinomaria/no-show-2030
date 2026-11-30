import type { Option } from '../../domain/types';
import { events } from '../events';

export const circularVehicleLifecycle: Option = {
  id: 'circular-vehicle-lifecycle',
  title: 'Circular Vehicle Lifecycle',
  focus: 'Creating Value Throughout the Vehicle Lifecycle',
  summary:
    'Scania moves beyond selling new trucks by creating value through maintenance, refurbishment, remanufacturing, and material recovery.',
  actions: [
    {
      id: 'maintenance',
      title: 'Long-Term Maintenance and Vehicle Monitoring Services',
      description:
        'Offers long-term maintenance contracts and vehicle condition monitoring to extend vehicle and component lifespans.',
      actors: [
        { actorId: 'scania', role: 'Monitors trucks and plans their maintenance.' },
        { actorId: 'hauliers', role: 'Share vehicle data and keep trucks for longer.' },
        { actorId: 'workshops', role: 'Carry out preventive maintenance.' },
        { actorId: 'technology-providers', role: 'Supply the monitoring tools.' },
        { actorId: 'component-suppliers', role: 'Supply replacement parts.' },
      ],
      relationships: [
        {
          from: 'scania',
          to: 'hauliers',
          label: 'provides monitoring and maintenance services',
          direction: 'one-way',
        },
        {
          from: 'hauliers',
          to: 'scania',
          label: 'share vehicle condition data',
          direction: 'one-way',
        },
        {
          from: 'scania',
          to: 'workshops',
          label: 'coordinates preventive maintenance',
          direction: 'one-way',
          changes: 'workshops-maintain',
        },
        {
          from: 'component-suppliers',
          to: 'workshops',
          label: 'provide replacement parts',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'maintenance-economic',
          category: 'economic',
          text: 'Recurring service revenue for Scania; potentially lower repair costs and downtime for hauliers.',
          dependsOn: [events.monitoring, events.serviceContracts],
        },
        {
          id: 'maintenance-environmental',
          category: 'environmental',
          text: 'Longer vehicle and component lifespans may reduce demand for new materials and components.',
          dependsOn: [events.monitoring],
        },
        {
          id: 'maintenance-system',
          category: 'system',
          text: 'Shifts maintenance from reactive repairs towards long-term lifecycle management.',
          dependsOn: [events.monitoring, events.serviceContracts],
        },
        {
          id: 'maintenance-risk',
          category: 'risk',
          text: 'Technology costs, data ownership, and possible conflicts between extending vehicle lifespans and new truck sales.',
          dependsOn: [events.dataTrust],
        },
      ],
      beneficiaries: ['Hauliers, through less downtime', 'Workshops, through planned work'],
      unintendedEffects: [
        'Older, less efficient trucks may stay on the road for longer',
        'Independent workshops may lose access to data',
      ],
    },
    {
      id: 'take-back',
      title: 'Take-Back and Remanufacturing Programmes',
      description:
        'Establishes programmes to collect used trucks and components, inspect them, and remanufacture suitable parts for reuse.',
      actors: [
        { actorId: 'scania', role: 'Runs the take-back programme and sells restored parts.' },
        { actorId: 'hauliers', role: 'Return used trucks and components.' },
        { actorId: 'workshops', role: 'Inspect and sort what comes back.' },
        { actorId: 'remanufacturers', role: 'Restore used components.' },
        {
          actorId: 'component-suppliers',
          role: 'Supply new parts where used ones cannot be restored.',
        },
        { actorId: 'logistics-companies', role: 'Transport used parts back.' },
      ],
      relationships: [
        {
          from: 'scania',
          to: 'hauliers',
          label: 'establishes take-back programme',
          direction: 'one-way',
        },
        {
          from: 'hauliers',
          to: 'scania',
          label: 'return used trucks and components',
          direction: 'one-way',
        },
        {
          from: 'scania',
          to: 'remanufacturers',
          label: 'inspect and sort components',
          direction: 'one-way',
        },
        {
          from: 'workshops',
          to: 'remanufacturers',
          label: 'inspect and sort components',
          direction: 'one-way',
        },
        {
          from: 'remanufacturers',
          to: 'spare-parts-market',
          label: 'restore used components',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'take-back-economic',
          category: 'economic',
          text: 'Revenue from remanufactured components and lifecycle services; potentially lower component costs for hauliers.',
          dependsOn: [events.takeBack, events.reman],
        },
        {
          id: 'take-back-environmental',
          category: 'environmental',
          text: 'Reduced demand for virgin materials and new component production; less waste.',
          dependsOn: [events.reman],
        },
        {
          id: 'take-back-system',
          category: 'system',
          text: 'Hauliers become suppliers of used components as well as customers of new vehicles and services.',
          dependsOn: [events.takeBack],
        },
        {
          id: 'take-back-risk',
          category: 'risk',
          text: 'Collection costs, uncertain component quality, warranty responsibilities, and competition with new component sales.',
          dependsOn: [events.takeBack],
        },
      ],
      beneficiaries: [
        'Hauliers, through cheaper components',
        'Remanufacturing facilities, through new business',
      ],
      unintendedEffects: [
        'Collecting parts adds transport',
        'Suppliers of new components may lose sales',
      ],
    },
    {
      id: 'battery-second-life',
      title: 'Battery Second-Life and Material Recovery Partnerships',
      description:
        'Partners with battery specialists and recycling companies to repurpose suitable used batteries and recover valuable materials from batteries that cannot be reused.',
      actors: [
        { actorId: 'scania', role: 'Takes batteries back and assesses them with partners.' },
        { actorId: 'hauliers', role: 'Return used batteries.' },
        {
          actorId: 'battery-suppliers',
          role: 'Assess used batteries and use recovered materials in new ones.',
        },
        { actorId: 'energy-storage', role: 'Give suitable batteries a second life.' },
        { actorId: 'recyclers', role: 'Recover materials from the rest.' },
        { actorId: 'energy-providers', role: 'Use stored electricity to balance supply.' },
      ],
      relationships: [
        { from: 'hauliers', to: 'scania', label: 'return used batteries', direction: 'one-way' },
        {
          from: 'scania',
          to: 'battery-sorting',
          label: 'assess battery condition',
          direction: 'one-way',
        },
        {
          from: 'battery-suppliers',
          to: 'battery-sorting',
          label: 'assess battery condition',
          direction: 'one-way',
        },
        {
          from: 'battery-sorting',
          to: 'energy-storage',
          label: 'sends suitable batteries',
          direction: 'one-way',
        },
        {
          from: 'energy-storage',
          to: 'second-life',
          label: 'reuse batteries',
          direction: 'one-way',
        },
        {
          from: 'battery-sorting',
          to: 'recyclers',
          label: 'sends unsuitable batteries',
          direction: 'one-way',
        },
        {
          from: 'recyclers',
          to: 'recovered-materials',
          label: 'recover materials',
          direction: 'one-way',
        },
        {
          from: 'recovered-materials',
          to: 'battery-suppliers',
          label: 'supply',
          direction: 'one-way',
        },
        {
          from: 'battery-suppliers',
          to: 'new-batteries',
          label: 'use recovered materials',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'battery-second-life-economic',
          category: 'economic',
          text: 'Potential revenue from second-life battery services and recycling partnerships; recovered materials may reduce dependence on virgin material purchases.',
          dependsOn: [events.secondLife, events.batteryReturns],
        },
        {
          id: 'battery-second-life-environmental',
          category: 'environmental',
          text: 'Better battery utilisation, reduced battery waste, and recovery of valuable materials.',
          dependsOn: [events.recycling, events.batteryReturns],
        },
        {
          id: 'battery-second-life-system',
          category: 'system',
          text: 'Connects Scania’s vehicle business with energy storage and recycling industries.',
          dependsOn: [events.secondLife, events.recycling],
        },
        {
          id: 'battery-second-life-risk',
          category: 'risk',
          text: 'Battery safety, transport and storage requirements, uncertain second-life demand, and ownership of recovered materials.',
          dependsOn: [events.batteryReturns, events.secondLife],
        },
      ],
      beneficiaries: [
        'Energy storage and recycling companies, through new supply',
        'Battery suppliers, through recovered materials',
      ],
      unintendedEffects: [
        'Second-life use delays the recovery of materials',
        'Moving used batteries brings safety risks',
      ],
    },
  ],
};
