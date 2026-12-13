// Test set-up (bunfig.toml preload): many tests use tiny secret ballots, so the small-box rule (engine: secretMin) is off here.
// The tests of the rule set globalThis.AOA_SECRET_MIN back to 5 themselves. Production code never sets it.
(globalThis as { AOA_SECRET_MIN?: number }).AOA_SECRET_MIN = 0;
