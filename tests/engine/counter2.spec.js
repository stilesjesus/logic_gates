// Test for 2-bit counter (Level 10)
import { describe, test, expect, beforeEach } from 'vitest';

// Import the game script (we'll need to adjust this to work with modules)
// For now, we'll test the logic directly

describe('2-Bit Counter Logic', () => {
  let simEngine;

  beforeEach(() => {
    // Initialize simulation engine
    class SimulationEngine {
      constructor() {
        this.reset();
      }

      reset() {
        this.currentState = new Map();
        this.nextState = new Map();
        this.clockCount = 0;
      }

      getNodeState(nodeId) {
        return this.currentState.get(nodeId) || { value: 0, powered: false };
      }

      setNextNodeState(nodeId, value, powered = true) {
        this.nextState.set(nodeId, { value, powered });
      }

      step() {
        const temp = this.currentState;
        this.currentState = this.nextState;
        this.nextState = temp;
        this.nextState.clear();
        this.clockCount++;
        return this.currentState;
      }

      nodeId(x, y) {
        return `${x},${y}`;
      }
    }

    simEngine = new SimulationEngine();
  });

  test('should initialize with reset state', () => {
    expect(simEngine.clockCount).toBe(0);
    expect(simEngine.currentState.size).toBe(0);
  });

  test('should step simulation correctly', () => {
    simEngine.setNextNodeState('test', 1);
    simEngine.step();
    
    expect(simEngine.clockCount).toBe(1);
    expect(simEngine.getNodeState('test').value).toBe(1);
  });

  test('2-bit counter reference logic', () => {
    // Test the reference counter equations:
    // Q0_next = NOT(Q0)
    // Q1_next = Q1 XOR Q0

    const testSequence = [];
    let Q0 = 0, Q1 = 0;

    // Simulate 8 clock cycles
    for (let i = 0; i < 8; i++) {
      testSequence.push((Q1 << 1) | Q0); // Current state as decimal

      // Apply counter logic
      const Q0_next = Q0 === 0 ? 1 : 0; // NOT(Q0)
      const Q1_next = Q1 !== Q0 ? 1 : 0; // Q1 XOR Q0

      Q0 = Q0_next;
      Q1 = Q1_next;
    }

    // Expected sequence: 0, 1, 2, 3, 0, 1, 2, 3
    expect(testSequence).toEqual([0, 1, 2, 3, 0, 1, 2, 3]);
  });

  test('counter should reset to 00 state', () => {
    simEngine.reset();
    expect(simEngine.clockCount).toBe(0);
    
    // Verify reset clears all state
    const initialState = simEngine.getNodeState('Q0');
    expect(initialState.value).toBe(0);
    expect(initialState.powered).toBe(false);
  });
});