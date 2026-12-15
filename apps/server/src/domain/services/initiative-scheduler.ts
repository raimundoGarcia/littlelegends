export interface CombatantDefinition {
  id: string;
  side: string;
  initiative: number;
}

export type TimelineEvent =
  | {
      kind: "activation";
      combatantId: string;
      scheduledAtTick: number;
    }
  | {
      kind: "cast-resolution";
      castId: string;
      casterId: string;
      scheduledAtTick: number;
    };

export interface CombatantProgress {
  id: string;
  side: string;
  initiative: number;
  bar: number;
}

export interface CastProgress {
  castId: string;
  casterId: string;
  progress: number;
  requiredProgress: number;
}

interface CombatantState extends CombatantDefinition {
  bar: number;
  rosterOrder: number;
}

interface CastState {
  castId: string;
  casterId: string;
  progress: number;
  requiredProgress: number;
  sequence: number;
  queued: boolean;
}

export class InitiativeScheduler {
  private readonly combatants = new Map<string, CombatantState>();
  private readonly sideOrder: string[] = [];
  private readonly sideIndexes = new Map<string, number>();
  private readonly rosterSize: number;
  private readonly readyQueue: TimelineEvent[] = [];
  private readonly casts = new Map<string, CastState>();
  private readonly lastTiedCombatantOrderBySide = new Map<string, number>();
  private nextTieSideIndex = 0;
  private nextCastSequence = 0;
  private currentTick = 0;
  private activeCombatantId: string | null = null;

  constructor(definitions: readonly CombatantDefinition[]) {
    if (definitions.length === 0) {
      throw new Error("At least one combatant is required.");
    }

    this.rosterSize = definitions.length;
    definitions.forEach((definition, rosterOrder) => {
      this.validateCombatantDefinition(definition);

      if (this.combatants.has(definition.id)) {
        throw new Error(`Combatant "${definition.id}" is already registered.`);
      }

      if (!this.sideIndexes.has(definition.side)) {
        this.sideIndexes.set(definition.side, this.sideOrder.length);
        this.sideOrder.push(definition.side);
      }

      this.combatants.set(definition.id, {
        ...definition,
        bar: 0,
        rosterOrder,
      });
    });
  }

  get logicalTick(): number {
    return this.currentTick;
  }

  get currentTurnCombatantId(): string | null {
    return this.activeCombatantId;
  }

  getCombatants(): CombatantProgress[] {
    return [...this.combatants.values()].map(({ id, side, initiative, bar }) => ({
      id,
      side,
      initiative,
      bar,
    }));
  }

  getActiveCasts(): CastProgress[] {
    return [...this.casts.values()].map(
      ({ castId, casterId, progress, requiredProgress }) => ({
        castId,
        casterId,
        progress,
        requiredProgress,
      }),
    );
  }

  getPendingEvents(): TimelineEvent[] {
    return this.readyQueue.map((event) => ({ ...event }));
  }

  setInitiative(combatantId: string, initiative: number): void {
    this.validateInitiative(initiative);
    this.getCombatantState(combatantId).initiative = initiative;
  }

  takeNextEvent(): TimelineEvent {
    if (this.activeCombatantId !== null) {
      throw new Error(
        `Combatant "${this.activeCombatantId}" must finish its turn first.`,
      );
    }

    if (this.readyQueue.length === 0) {
      this.advanceToNextEvents();
    }

    const event = this.readyQueue.shift();

    if (!event) {
      throw new Error("No timeline event is available.");
    }

    if (event.kind === "activation") {
      this.activeCombatantId = event.combatantId;
    } else {
      this.casts.delete(event.castId);
    }

    return event;
  }

  completeTurn(combatantId: string): void {
    if (this.activeCombatantId !== combatantId) {
      throw new Error(`Combatant "${combatantId}" does not have the active turn.`);
    }

    this.getCombatantState(combatantId).bar = 0;
    this.activeCombatantId = null;
  }

  startCast(
    castId: string,
    casterId: string,
    requiredProgress: number,
  ): TimelineEvent | null {
    if (this.activeCombatantId !== casterId) {
      throw new Error(`Combatant "${casterId}" does not have the active turn.`);
    }

    if (!Number.isFinite(requiredProgress) || requiredProgress < 0) {
      throw new RangeError("Cast progress requirement must be a non-negative number.");
    }

    if (this.casts.has(castId)) {
      throw new Error(`Cast "${castId}" is already registered.`);
    }

    if ([...this.casts.values()].some((cast) => cast.casterId === casterId)) {
      throw new Error(`Combatant "${casterId}" already has a cast in progress.`);
    }

    if (requiredProgress === 0) {
      return {
        kind: "cast-resolution",
        castId,
        casterId,
        scheduledAtTick: this.currentTick,
      };
    }

    this.casts.set(castId, {
      castId,
      casterId,
      progress: 0,
      requiredProgress,
      sequence: this.nextCastSequence,
      queued: false,
    });
    this.nextCastSequence += 1;

    return null;
  }

  cancelCast(castId: string): void {
    const cast = this.getCastState(castId);

    if (this.activeCombatantId !== cast.casterId) {
      throw new Error(
        `Combatant "${cast.casterId}" must have the active turn to cancel this cast.`,
      );
    }

    this.removeCast(castId);
  }

  interruptCast(castId: string): void {
    this.getCastState(castId);
    this.removeCast(castId);
  }

  removeCombatant(combatantId: string): void {
    this.getCombatantState(combatantId);
    this.combatants.delete(combatantId);
    this.readyQueue.splice(
      0,
      this.readyQueue.length,
      ...this.readyQueue.filter(
        (event) => event.kind !== "activation" || event.combatantId !== combatantId,
      ),
    );

    for (const cast of this.casts.values()) {
      if (cast.casterId === combatantId) {
        this.removeCast(cast.castId);
      }
    }

    if (this.activeCombatantId === combatantId) {
      this.activeCombatantId = null;
    }
  }

  private advanceToNextEvents(): void {
    const ticksUntilNextEvent = this.findTicksUntilNextEvent();

    if (!Number.isSafeInteger(this.currentTick + ticksUntilNextEvent)) {
      throw new RangeError("Combat timeline exceeded its safe tick range.");
    }

    this.currentTick += ticksUntilNextEvent;

    const readyCombatants: CombatantState[] = [];

    for (const combatant of this.combatants.values()) {
      if (combatant.bar >= 100) {
        continue;
      }

      combatant.bar = Math.min(
        100,
        combatant.bar + combatant.initiative * ticksUntilNextEvent,
      );

      if (combatant.bar >= 100) {
        readyCombatants.push(combatant);
      }
    }

    const completedCasts: CastState[] = [];

    for (const cast of this.casts.values()) {
      if (cast.queued) {
        continue;
      }

      const caster = this.getCombatantState(cast.casterId);
      cast.progress = Math.min(
        cast.requiredProgress,
        cast.progress + caster.initiative * ticksUntilNextEvent,
      );

      if (cast.progress >= cast.requiredProgress) {
        cast.queued = true;
        completedCasts.push(cast);
      }
    }

    completedCasts.sort((left, right) => left.sequence - right.sequence);
    for (const cast of completedCasts) {
      this.readyQueue.push({
        kind: "cast-resolution",
        castId: cast.castId,
        casterId: cast.casterId,
        scheduledAtTick: this.currentTick,
      });
    }

    const orderedCombatants = this.orderTiedCombatants(readyCombatants);
    for (const combatant of orderedCombatants) {
      this.readyQueue.push({
        kind: "activation",
        combatantId: combatant.id,
        scheduledAtTick: this.currentTick,
      });
    }
  }

  private findTicksUntilNextEvent(): number {
    let earliestTickCount = Number.POSITIVE_INFINITY;

    for (const combatant of this.combatants.values()) {
      if (combatant.bar < 100 && combatant.initiative > 0) {
        earliestTickCount = Math.min(
          earliestTickCount,
          Math.ceil((100 - combatant.bar) / combatant.initiative),
        );
      }
    }

    for (const cast of this.casts.values()) {
      if (!cast.queued) {
        const caster = this.getCombatantState(cast.casterId);
        if (caster.initiative > 0) {
          earliestTickCount = Math.min(
            earliestTickCount,
            Math.ceil((cast.requiredProgress - cast.progress) / caster.initiative),
          );
        }
      }
    }

    if (!Number.isSafeInteger(earliestTickCount) || earliestTickCount < 1) {
      throw new Error("No combatant or cast can advance the timeline.");
    }

    return earliestTickCount;
  }

  private orderTiedCombatants(combatants: CombatantState[]): CombatantState[] {
    if (combatants.length < 2) {
      return combatants;
    }

    const groups = new Map<string, CombatantState[]>();
    for (const combatant of combatants) {
      const group = groups.get(combatant.side) ?? [];
      group.push(combatant);
      groups.set(combatant.side, group);
    }

    const participatingSides = [...groups.keys()].sort(
      (left, right) =>
        this.sideDistanceFromTieCursor(left) - this.sideDistanceFromTieCursor(right),
    );

    if (participatingSides.length > 1) {
      const startingSideIndex = this.sideIndexes.get(participatingSides[0]);
      if (startingSideIndex === undefined) {
        throw new Error("A combatant has an unregistered side.");
      }
      this.nextTieSideIndex = (startingSideIndex + 1) % this.sideOrder.length;
    }

    for (const [side, group] of groups) {
      const lastOrder = this.lastTiedCombatantOrderBySide.get(side) ?? -1;
      group.sort(
        (left, right) =>
          this.combatantDistanceFromCursor(left.rosterOrder, lastOrder) -
          this.combatantDistanceFromCursor(right.rosterOrder, lastOrder),
      );
      const firstCombatant = group[0];
      if (firstCombatant) {
        this.lastTiedCombatantOrderBySide.set(side, firstCombatant.rosterOrder);
      }
    }

    const ordered: CombatantState[] = [];
    while (participatingSides.some((side) => (groups.get(side)?.length ?? 0) > 0)) {
      for (const side of participatingSides) {
        const combatant = groups.get(side)?.shift();
        if (combatant) {
          ordered.push(combatant);
        }
      }
    }

    return ordered;
  }

  private sideDistanceFromTieCursor(side: string): number {
    const sideIndex = this.sideIndexes.get(side);
    if (sideIndex === undefined) {
      throw new Error(`Side "${side}" is not registered.`);
    }

    return (sideIndex - this.nextTieSideIndex + this.sideOrder.length) %
      this.sideOrder.length;
  }

  private combatantDistanceFromCursor(order: number, lastOrder: number): number {
    const distance = (order - lastOrder + this.rosterSize) % this.rosterSize;
    return distance === 0 ? this.rosterSize : distance;
  }

  private validateCombatantDefinition(definition: CombatantDefinition): void {
    if (!definition.id.trim()) {
      throw new Error("Combatant id must not be empty.");
    }
    if (!definition.side.trim()) {
      throw new Error(`Combatant "${definition.id}" must have a side.`);
    }
    this.validateInitiative(definition.initiative);
  }

  private validateInitiative(initiative: number): void {
    if (!Number.isFinite(initiative) || initiative < 0) {
      throw new RangeError("Initiative must be a non-negative finite number.");
    }
  }

  private getCombatantState(combatantId: string): CombatantState {
    const combatant = this.combatants.get(combatantId);
    if (!combatant) {
      throw new Error(`Combatant "${combatantId}" is not registered.`);
    }
    return combatant;
  }

  private getCastState(castId: string): CastState {
    const cast = this.casts.get(castId);
    if (!cast) {
      throw new Error(`Cast "${castId}" is not in progress.`);
    }
    return cast;
  }

  private removeCast(castId: string): void {
    this.casts.delete(castId);
    this.readyQueue.splice(
      0,
      this.readyQueue.length,
      ...this.readyQueue.filter(
        (event) => event.kind !== "cast-resolution" || event.castId !== castId,
      ),
    );
  }
}
