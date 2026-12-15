import assert from "node:assert/strict";
import test from "node:test";
import { InitiativeScheduler } from "../src/domain/services/initiative-scheduler.js";

test("initiative fills to 100, remains full during a turn, then resets", () => {
  const scheduler = new InitiativeScheduler([
    { id: "hero", side: "heroes", initiative: 50 },
  ]);

  const event = scheduler.takeNextEvent();
  assert.deepEqual(event, {
    kind: "activation",
    combatantId: "hero",
    scheduledAtTick: 2,
  });
  assert.equal(scheduler.getCombatants()[0].bar, 100);

  scheduler.completeTurn("hero");
  assert.equal(scheduler.getCombatants()[0].bar, 0);
  assert.equal(scheduler.takeNextEvent().scheduledAtTick, 4);
});

test("simultaneous activations alternate sides and rotate within each side", () => {
  const scheduler = new InitiativeScheduler([
    { id: "hero-1", side: "heroes", initiative: 50 },
    { id: "hero-2", side: "heroes", initiative: 50 },
    { id: "enemy-1", side: "enemies", initiative: 50 },
  ]);

  const takeActivationOrder = (): string[] => {
    const ids: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      const event = scheduler.takeNextEvent();
      assert.equal(event.kind, "activation");
      if (event.kind === "activation") {
        ids.push(event.combatantId);
        scheduler.completeTurn(event.combatantId);
      }
    }
    return ids;
  };

  assert.deepEqual(takeActivationOrder(), ["hero-1", "enemy-1", "hero-2"]);
  assert.deepEqual(takeActivationOrder(), ["enemy-1", "hero-2", "hero-1"]);
});

test("a cast advances with its caster and resolves before a simultaneous activation", () => {
  const scheduler = new InitiativeScheduler([
    { id: "mage", side: "heroes", initiative: 50 },
  ]);

  scheduler.takeNextEvent();
  assert.equal(scheduler.startCast("fireball", "mage", 100), null);
  scheduler.completeTurn("mage");

  assert.deepEqual(scheduler.takeNextEvent(), {
    kind: "cast-resolution",
    castId: "fireball",
    casterId: "mage",
    scheduledAtTick: 4,
  });
  assert.deepEqual(scheduler.takeNextEvent(), {
    kind: "activation",
    combatantId: "mage",
    scheduledAtTick: 4,
  });
});

test("a long cast remains active across the caster's turn and can be canceled freely", () => {
  const scheduler = new InitiativeScheduler([
    { id: "mage", side: "heroes", initiative: 50 },
  ]);

  scheduler.takeNextEvent();
  scheduler.startCast("long-spell", "mage", 150);
  scheduler.completeTurn("mage");

  scheduler.takeNextEvent();
  assert.deepEqual(scheduler.getActiveCasts(), [
    {
      castId: "long-spell",
      casterId: "mage",
      progress: 100,
      requiredProgress: 150,
    },
  ]);
  assert.throws(
    () => scheduler.startCast("second-spell", "mage", 20),
    /already has a cast in progress/,
  );

  scheduler.cancelCast("long-spell");
  assert.deepEqual(scheduler.getActiveCasts(), []);
  scheduler.completeTurn("mage");
});

test("a cast interruption removes its pending resolution", () => {
  const scheduler = new InitiativeScheduler([
    { id: "mage", side: "heroes", initiative: 100 },
    { id: "enemy", side: "enemies", initiative: 50 },
  ]);

  scheduler.takeNextEvent();
  scheduler.startCast("spell", "mage", 50);
  scheduler.completeTurn("mage");

  scheduler.interruptCast("spell");
  assert.deepEqual(scheduler.getActiveCasts(), []);
  assert.deepEqual(scheduler.getPendingEvents(), []);
});

test("the scheduler reports when all remaining progress rates are zero", () => {
  const scheduler = new InitiativeScheduler([
    { id: "slowed", side: "heroes", initiative: 0 },
  ]);

  assert.throws(() => scheduler.takeNextEvent(), /No combatant or cast can advance/);
});
