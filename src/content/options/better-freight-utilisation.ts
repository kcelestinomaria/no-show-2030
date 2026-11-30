import type { Option } from '../../domain/types';
import { events } from '../events';

export const betterFreightUtilisation: Option = {
  id: 'better-freight-utilisation',
  title: 'Better Freight Utilisation',
  focus: 'Changing Scania’s Business Model',
  summary:
    'Scania helps hauliers make better use of existing vehicles and transport capacity instead of relying mainly on selling more trucks.',
  actions: [
    {
      id: 'fleet-management',
      title: 'Fleet Management and Optimisation Services',
      description:
        'Develops digital services to help hauliers optimise vehicle utilisation, routes, and fleet operations.',
      actors: [
        { actorId: 'scania', role: 'Builds and runs the fleet services.' },
        { actorId: 'hauliers', role: 'Use the services and share operating data.' },
        { actorId: 'technology-providers', role: 'Supply the digital tools behind the services.' },
        { actorId: 'drivers', role: 'Follow the new routes and generate the data.' },
      ],
      relationships: [
        {
          from: 'scania',
          to: 'hauliers',
          label: 'provides fleet management services',
          direction: 'one-way',
        },
        { from: 'hauliers', to: 'scania', label: 'share operational data', direction: 'one-way' },
        {
          from: 'technology-providers',
          to: 'scania',
          label: 'provide digital tools',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'fleet-management-economic',
          category: 'economic',
          text: 'Recurring service revenue for Scania; potentially lower operating costs for hauliers.',
          dependsOn: [events.connectedTrucks, events.serviceContracts],
        },
        {
          id: 'fleet-management-environmental',
          category: 'environmental',
          text: 'Better route planning and vehicle utilisation may reduce fuel consumption and unnecessary journeys.',
          dependsOn: [events.connectedTrucks],
        },
        {
          id: 'fleet-management-system',
          category: 'system',
          text: 'Scania develops long-term service relationships with hauliers.',
          dependsOn: [events.serviceContracts],
        },
        {
          id: 'fleet-management-risk',
          category: 'risk',
          text: 'Data-sharing concerns, cybersecurity, and investment in digital infrastructure.',
          dependsOn: [events.dataTrust],
        },
      ],
      beneficiaries: [
        'Scania, through recurring revenue',
        'Hauliers, through lower operating costs',
      ],
      unintendedEffects: [
        'Cheaper trips may lead to more trips',
        'Drivers may feel more closely watched',
      ],
    },
    {
      id: 'shared-capacity',
      title: 'Shared Truck Capacity and Freight Coordination',
      description:
        'Provides a platform to connect available truck capacity from different hauliers with freight demand.',
      actors: [
        { actorId: 'scania', role: 'Provides the platform and its rules.' },
        { actorId: 'hauliers', role: 'Offer spare capacity and take matched loads.' },
        { actorId: 'freight-customers', role: 'Post the freight they need moved.' },
        {
          actorId: 'logistics-platforms',
          role: 'Contribute matching know-how and connections to existing freight markets.',
        },
      ],
      relationships: [
        {
          from: 'hauliers',
          to: 'coordination-platform',
          label: 'share available truck capacity',
          direction: 'one-way',
        },
        {
          from: 'freight-customers',
          to: 'coordination-platform',
          label: 'provide transport demand',
          direction: 'one-way',
        },
        {
          from: 'coordination-platform',
          to: 'hauliers',
          label: 'matches capacity with freight demand',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'shared-capacity-economic',
          category: 'economic',
          text: 'Potential platform revenue for Scania; better asset utilisation and additional business opportunities for hauliers.',
          dependsOn: [events.haulierShare, events.shipData],
        },
        {
          id: 'shared-capacity-environmental',
          category: 'environmental',
          text: 'Reduced empty journeys and potentially less demand for additional trucks.',
          dependsOn: [events.haulierShare],
        },
        {
          id: 'shared-capacity-system',
          category: 'system',
          text: 'Competing hauliers become potential collaborators through shared capacity.',
          dependsOn: [events.haulierShare],
        },
        {
          id: 'shared-capacity-risk',
          category: 'risk',
          text: 'Competition between hauliers, data-sharing concerns, and unequal distribution of benefits.',
          dependsOn: [events.dataTrust],
        },
      ],
      beneficiaries: ['Hauliers with spare capacity', 'Freight customers, through more choice'],
      unintendedEffects: [
        'Small hauliers may become dependent on the platform',
        'Fewer empty trips may mean fewer truck sales for Scania',
      ],
    },
    {
      id: 'operational-contracts',
      title: 'Long-Term Operational Service Contracts',
      description:
        'Offers long-term operational services and performance-based contracts instead of relying mainly on one-time vehicle sales.',
      actors: [
        { actorId: 'scania', role: 'Takes responsibility for how well the trucks perform.' },
        { actorId: 'hauliers', role: 'Pay for service and performance over time.' },
        {
          actorId: 'financial-institutions',
          role: 'Finance trucks around service income instead of a single sale.',
        },
        { actorId: 'technology-providers', role: 'Measure performance for the contracts.' },
      ],
      relationships: [
        {
          from: 'scania',
          to: 'hauliers',
          label: 'provides long-term operational services',
          direction: 'one-way',
          changes: 'scania-sells-trucks',
        },
        { from: 'hauliers', to: 'scania', label: 'pay service fees', direction: 'one-way' },
        {
          from: 'technology-providers',
          to: 'scania',
          label: 'provide performance data',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'operational-contracts-economic',
          category: 'economic',
          text: 'More predictable and recurring revenue for Scania; potentially lower operating costs for hauliers.',
          dependsOn: [events.serviceContracts, events.perfTerms],
        },
        {
          id: 'operational-contracts-environmental',
          category: 'environmental',
          text: 'Incentives for operational efficiency may reduce energy consumption and emissions.',
          dependsOn: [events.perfTerms, events.connectedTrucks],
        },
        {
          id: 'operational-contracts-system',
          category: 'system',
          text: 'Shifts the customer relationship from vehicle transactions to long-term service partnerships.',
          dependsOn: [events.serviceContracts],
        },
        {
          id: 'operational-contracts-risk',
          category: 'risk',
          text: 'Contractual complexity, disagreements over performance, and additional responsibilities for Scania.',
          dependsOn: [events.perfTerms],
        },
      ],
      beneficiaries: ['Scania, through steadier income', 'Hauliers, through predictable costs'],
      unintendedEffects: [
        'Hauliers may find it hard to switch supplier',
        'Performance targets may reward what is easy to measure',
      ],
    },
  ],
};
