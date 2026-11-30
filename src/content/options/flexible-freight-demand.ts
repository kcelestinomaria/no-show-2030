import type { Option } from '../../domain/types';
import { events } from '../events';

export const flexibleFreightDemand: Option = {
  id: 'flexible-freight-demand',
  title: 'Flexible Freight Demand',
  focus: 'Changing Market Incentives',
  summary:
    'Scania collaborates with hauliers and freight customers to encourage more flexible and coordinated freight demand instead of simply responding to existing delivery expectations.',
  actions: [
    {
      id: 'flexible-windows',
      title: 'Flexible Delivery Windows',
      description:
        'Encourages freight customers and retailers to offer flexible delivery times instead of prioritising the fastest possible delivery.',
      actors: [
        { actorId: 'scania', role: 'Supports customers with flexible logistics solutions.' },
        { actorId: 'freight-customers', role: 'Relax their delivery requirements.' },
        { actorId: 'hauliers', role: 'Plan fuller, better-timed trips.' },
        { actorId: 'retailers', role: 'Offer slower or flexible delivery.' },
        { actorId: 'consumers', role: 'Accept a wider delivery window.' },
      ],
      relationships: [
        {
          from: 'scania',
          to: 'freight-customers',
          label: 'supports flexible logistics solutions',
          direction: 'one-way',
        },
        {
          from: 'retailers',
          to: 'consumers',
          label: 'offer flexible delivery options',
          direction: 'one-way',
        },
        {
          from: 'consumers',
          to: 'retailers',
          label: 'accept flexible delivery windows',
          direction: 'one-way',
        },
        {
          from: 'freight-customers',
          to: 'hauliers',
          label: 'provide flexible delivery requirements',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'flexible-windows-economic',
          category: 'economic',
          text: 'Potentially lower logistics costs and better fleet utilisation.',
          dependsOn: [events.flexOffer, events.flexAccept],
        },
        {
          id: 'flexible-windows-environmental',
          category: 'environmental',
          text: 'More flexible schedules may enable shipment consolidation and fewer unnecessary journeys.',
          dependsOn: [events.flexAccept, events.consolidate],
        },
        {
          id: 'flexible-windows-system',
          category: 'system',
          text: 'Consumers and freight customers become active participants in changing transport demand.',
          dependsOn: [events.flexOffer, events.flexAccept],
        },
        {
          id: 'flexible-windows-risk',
          category: 'risk',
          text: 'Consumer resistance and reduced competitiveness for retailers offering slower delivery.',
          dependsOn: [events.flexAccept],
        },
      ],
      beneficiaries: [
        'Hauliers, through fuller trucks',
        'Retailers and freight customers, through lower costs',
      ],
      unintendedEffects: [
        'People who cannot wait may pay more',
        'Goods may need to be stored for longer',
      ],
    },
    {
      id: 'consolidation',
      title: 'Freight Consolidation and Shipment Coordination',
      description:
        'Helps freight customers and hauliers consolidate shipments to improve truck loading and reduce fragmented deliveries.',
      actors: [
        { actorId: 'scania', role: 'Provides coordination and optimisation services.' },
        { actorId: 'freight-customers', role: 'Share what they need to ship and when.' },
        { actorId: 'hauliers', role: 'Combine compatible shipments.' },
        { actorId: 'logistics-companies', role: 'Organise shipments across customers.' },
        { actorId: 'warehouses', role: 'Hold and group goods until a load is ready.' },
      ],
      relationships: [
        {
          from: 'freight-customers',
          to: 'coordination-platform',
          label: 'share shipment information',
          direction: 'one-way',
        },
        {
          from: 'coordination-platform',
          to: 'hauliers',
          label: 'coordinates shipments',
          direction: 'one-way',
        },
        {
          from: 'hauliers',
          to: 'consolidated-loads',
          label: 'combine compatible shipments',
          direction: 'one-way',
        },
        {
          from: 'scania',
          to: 'logistics-companies',
          label: 'provides coordination and optimisation services',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'consolidation-economic',
          category: 'economic',
          text: 'Better vehicle utilisation and lower transport costs per shipment; potential coordination service revenue for Scania.',
          dependsOn: [events.shipData, events.consolidate],
        },
        {
          id: 'consolidation-environmental',
          category: 'environmental',
          text: 'Fewer partially loaded trucks and potentially fewer transport journeys.',
          dependsOn: [events.consolidate],
        },
        {
          id: 'consolidation-system',
          category: 'system',
          text: 'Encourages collaboration between customers and logistics providers.',
          dependsOn: [events.shipData],
        },
        {
          id: 'consolidation-risk',
          category: 'risk',
          text: 'Different delivery requirements, data-sharing concerns, and coordination costs.',
          dependsOn: [events.dataTrust, events.shipData],
        },
      ],
      beneficiaries: [
        'Freight customers, through lower cost per shipment',
        'Hauliers, through fuller trucks',
      ],
      unintendedEffects: [
        'Some goods may arrive later',
        'Warehouses may need more space and handling',
      ],
    },
    {
      id: 'freight-contracts',
      title: 'Long-Term Freight Coordination Contracts',
      description:
        'Develops long-term agreements with freight customers and hauliers to coordinate transport demand and capacity.',
      actors: [
        { actorId: 'scania', role: 'Sets up and supports the agreements.' },
        { actorId: 'hauliers', role: 'Commit transport capacity.' },
        { actorId: 'freight-customers', role: 'Commit to predictable demand.' },
        { actorId: 'logistics-companies', role: 'Match demand with capacity over time.' },
      ],
      relationships: [
        {
          from: 'scania',
          to: 'freight-customers',
          label: 'establishes long-term service agreements',
          direction: 'two-way',
        },
        {
          from: 'freight-customers',
          to: 'hauliers',
          label: 'provide predictable transport demand',
          direction: 'one-way',
        },
        {
          from: 'hauliers',
          to: 'freight-customers',
          label: 'commit transport capacity',
          direction: 'one-way',
          changes: 'hauliers-carry-freight',
        },
        {
          from: 'logistics-companies',
          to: 'hauliers',
          label: 'coordinate demand and capacity',
          direction: 'one-way',
        },
      ],
      consequences: [
        {
          id: 'freight-contracts-economic',
          category: 'economic',
          text: 'More predictable revenue opportunities and stronger customer relationships; potentially lower procurement and logistics costs.',
          dependsOn: [events.freightContracts],
        },
        {
          id: 'freight-contracts-environmental',
          category: 'environmental',
          text: 'More predictable demand may improve route planning, load coordination, and vehicle utilisation.',
          dependsOn: [events.freightContracts, events.consolidate],
        },
        {
          id: 'freight-contracts-system',
          category: 'system',
          text: 'Shifts freight transport from short-term transactions towards long-term collaboration.',
          dependsOn: [events.freightContracts],
        },
        {
          id: 'freight-contracts-risk',
          category: 'risk',
          text: 'Contractual inflexibility, uncertain future demand, and unequal bargaining power.',
          dependsOn: [events.freightContracts],
        },
      ],
      beneficiaries: [
        'Hauliers, through steadier work',
        'Freight customers, through secured capacity',
      ],
      unintendedEffects: [
        'Newcomers may find the market harder to enter',
        'Capacity may sit idle if demand falls',
      ],
    },
  ],
};
