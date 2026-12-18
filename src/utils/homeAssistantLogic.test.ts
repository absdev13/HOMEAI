import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialHomeAssistantState } from '../data/homeAssistantSeed';
import {
  adjustClimateTarget,
  applySceneToState,
  computeLiveSmartHomePowerWatts,
  runAutomationNow,
  setCoverPosition,
  toggleEntityState,
  validateNewAutomation,
  validateNewEntity,
} from './homeAssistantLogic';

test('applySceneToState Filmabend dims living room lights and closes living room blinds', () => {
  const state = createInitialHomeAssistantState();
  const next = applySceneToState(state, 'filmabend');

  assert.equal(next.activeScene, 'filmabend');
  const livingLight = next.entities.find((e) => e.id === 'light-wohnzimmer-decke');
  const kitchenLight = next.entities.find((e) => e.id === 'light-kueche-zeile');
  const livingBlind = next.entities.find((e) => e.id === 'cover-wohnzimmer');

  assert.equal(livingLight?.stateOn, true);
  assert.equal(livingLight?.brightness, 20);
  assert.equal(kitchenLight?.stateOn, false);
  assert.equal(livingBlind?.coverPosition, 0);
});

test('applySceneToState Gute Nacht turns off lights, locks door, and lowers heating to 18.0', () => {
  const state = createInitialHomeAssistantState();
  const next = applySceneToState(state, 'gute_nacht');

  const anyLightOn = next.entities.some((e) => e.domain === 'light' && e.stateOn);
  const lock = next.entities.find((e) => e.id === 'lock-haustuer');
  const climate = next.entities.find((e) => e.id === 'climate-wohnzimmer');

  assert.equal(anyLightOn, false);
  assert.equal(lock?.stateOn, true);
  assert.equal(climate?.targetTemp, 18.0);
  assert.equal(climate?.climateMode, 'eco');
});

test('adjustClimateTarget clamps target temperature and logs user changes', () => {
  const state = createInitialHomeAssistantState();
  const warmer = adjustClimateTarget(state, 'climate-wohnzimmer', { delta: 0.5 });
  const climate = warmer.entities.find((e) => e.id === 'climate-wohnzimmer');
  assert.equal(climate?.targetTemp, 22.0);
  assert.equal(warmer.activityLog[0].source, 'Benutzer');

  const clamped = adjustClimateTarget(warmer, 'climate-wohnzimmer', { delta: 20 });
  assert.equal(
    clamped.entities.find((e) => e.id === 'climate-wohnzimmer')?.targetTemp,
    28.0
  );
});

test('runAutomationNow executes target entity and updates lastTriggered', () => {
  const state = createInitialHomeAssistantState();
  assert.equal(
    state.entities.find((e) => e.id === 'switch-espresso')?.stateOn,
    false
  );

  const next = runAutomationNow(state, 'auto-morning-coffee');
  assert.equal(
    next.entities.find((e) => e.id === 'switch-espresso')?.stateOn,
    true
  );
  assert.match(
    next.automations.find((a) => a.id === 'auto-morning-coffee')?.lastTriggered ?? '',
    /^Heute,/
  );
});

test('toggleEntityState, setCoverPosition, wattage math, and validators work accurately', () => {
  const state = createInitialHomeAssistantState();
  const wattsBefore = computeLiveSmartHomePowerWatts(state.entities, 48);
  const afterToggle = toggleEntityState(state, 'switch-espresso');
  const wattsAfter = computeLiveSmartHomePowerWatts(afterToggle.entities, 48);
  assert.ok(wattsAfter > wattsBefore);

  const halfCover = setCoverPosition(state, 'cover-wohnzimmer', 50);
  assert.equal(
    halfCover.entities.find((e) => e.id === 'cover-wohnzimmer')?.coverPosition,
    50
  );

  assert.ok(validateNewAutomation({ name: '', triggerLabel: '07:00', actionLabel: 'Licht an' }));
  assert.equal(
    validateNewAutomation({ name: 'Morgen', triggerLabel: '07:00', actionLabel: 'Licht an' }),
    null
  );

  assert.match(
    validateNewEntity({ name: 'Deckenlicht Wohnzimmer', existing: state.entities }) ?? '',
    /existiert bereits/
  );
  assert.equal(
    validateNewEntity({ name: 'Gartenlicht', existing: state.entities }),
    null
  );
});
