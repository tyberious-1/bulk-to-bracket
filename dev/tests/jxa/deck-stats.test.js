runSuite("deck-stats", {
  "applyCurveFirstRoleTargets: no-op when modePrefs.curveFirst is falsy": function () {
    const targets = { ramp: 10, draw: 10, removal: 8, wipe: 3 };
    const result = applyCurveFirstRoleTargets(targets, {});
    assertEqual(result.ramp, 10);
    assertEqual(result.draw, 10);
    assertEqual(result.removal, 8);
    assertEqual(result.wipe, 3);
  },

  "applyCurveFirstRoleTargets: no-op when modePrefs is undefined": function () {
    const targets = { ramp: 10, draw: 10, removal: 8, wipe: 3 };
    const result = applyCurveFirstRoleTargets(targets, undefined);
    assertEqual(result.ramp, 10);
    assertEqual(result.wipe, 3);
  },

  "applyCurveFirstRoleTargets: caps ramp at 4 and wipe at 1, boosts draw and removal by 4": function () {
    const targets = { ramp: 10, draw: 10, removal: 8, wipe: 3 };
    const result = applyCurveFirstRoleTargets(targets, { curveFirst: true });
    assertEqual(result.ramp, 4);
    assertEqual(result.draw, 14);
    assertEqual(result.removal, 12);
    assertEqual(result.wipe, 1);
  },

  "applyCurveFirstRoleTargets: a cap never raises a target already below it": function () {
    const targets = { ramp: 2, draw: 10, removal: 8, wipe: 0 };
    const result = applyCurveFirstRoleTargets(targets, { curveFirst: true });
    assertEqual(result.ramp, 2);
    assertEqual(result.wipe, 0);
  },

  "getSupportTargets: sliders in the middle leave the targets alone": function () {
    const result = getSupportTargets({ ramp: 11, draw: 12, removal: 9, wipe: 2 }, { supportAdjust: { ramp: 0, draw: 0, removal: 0, wipe: 0 } });
    assertEqual(JSON.stringify(result), JSON.stringify({ ramp: 11, draw: 12, removal: 9, wipe: 2 }));
    assertEqual(JSON.stringify(getSupportTargets(null, {})), JSON.stringify(normalizeRoleTargets(null)));
  },

  "getSupportTargets: a slider moves its own target and stops at zero": function () {
    const result = getSupportTargets({ ramp: 11, draw: 12, removal: 9, wipe: 2 }, { supportAdjust: { ramp: -5, draw: 5, removal: 0, wipe: -5 } });
    assertEqual(JSON.stringify(result), JSON.stringify({ ramp: 6, draw: 17, removal: 9, wipe: 0 }));
  },

  "getSupportTargets: sliders apply on top of Curve First": function () {
    const result = getSupportTargets({ ramp: 10, draw: 10, removal: 8, wipe: 3 }, { curveFirst: true, supportAdjust: { ramp: 2 } });
    assertEqual(result.ramp, 6);
    assertEqual(result.draw, 14);
  }
});
