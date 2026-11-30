// The shared data contract. Content is written against these types, selectors
// transform them, and screens render them.

export type ActorCategory =
  'manufacturer' | 'transport' | 'customer' | 'energy' | 'finance' | 'service' | 'public' | 'other';

interface NodeBase {
  /** Canonical id, unique across actors and system elements. */
  id: string;
  name: string;
  /** Other names the brief uses for the same thing. */
  aliases?: readonly string[];
}

/** A person or organisation that can act. */
export interface Actor extends NodeBase {
  kind: 'actor';
  category: ActorCategory;
}

/** A facility, asset or outcome that relationships can point to. */
export interface SystemElement extends NodeBase {
  kind: 'element';
}

export type SystemNode = Actor | SystemElement;

export type Direction = 'one-way' | 'two-way';

export interface Relationship {
  /** Node id. For a two-way relationship, the order of `from` and `to` has no meaning. */
  from: string;
  to: string;
  label: string;
  direction: Direction;
  /** Id of the baseline relationship this one changes, if any. */
  changes?: string;
}

/** One of today's relationships. */
export interface BaselineRelationship extends Relationship {
  id: string;
}

export const CONSEQUENCE_CATEGORIES = ['economic', 'environmental', 'system', 'risk'] as const;
export type ConsequenceCategory = (typeof CONSEQUENCE_CATEGORIES)[number];

/**
 * thin: a date on a plan. adjacent: partly under way. in-motion: actually happening.
 * See docs/decisions/0001-product-decisions.md.
 */
export type EventState = 'thin' | 'adjacent' | 'in-motion';

export interface EventDependency {
  label: string;
  state: EventState;
}

export interface Consequence {
  id: string;
  category: ConsequenceCategory;
  text: string;
  /** The events this consequence depends on. At least one. */
  dependsOn: readonly EventDependency[];
}

export interface ActorRole {
  actorId: string;
  role: string;
}

export interface Action {
  id: string;
  title: string;
  description: string;
  actors: readonly ActorRole[];
  relationships: readonly Relationship[];
  consequences: readonly Consequence[];
  beneficiaries: readonly string[];
  unintendedEffects: readonly string[];
}

/** A strategy the player can choose. */
export interface Option {
  id: string;
  title: string;
  /** Main transformation focus, shown on the strategy card. */
  focus: string;
  summary: string;
  actions: readonly Action[];
}
