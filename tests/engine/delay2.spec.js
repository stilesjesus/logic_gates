// Test for 2-cycle delay circuit (Level 12)
import { describe, test, expect, beforeEach } from 'vitest';

describe('2-Cycle Delay Circuit Logic', () => {
  let delayCircuit;

  beforeEach(() => {
    // D-Latch implementation for delay circuit
    class DLatch {
      constructor() {
        this.Q = 0;
        this.Qbar = 1;
      }

      update(D, enable) {
        if (enable) {
          this.Q = D;
          this.Qbar = D === 0 ? 1 : 0;
        }
        // When not enabled, maintain current state
        return { Q: this.Q, Qbar: this.Qbar };
      }

      reset() {
        this.Q = 0;
        this.Qbar = 1;
      }
    }

    // 2-cycle delay using two D-latches in series
    delayCircuit = {
      latchA: new DLatch(), // First stage
      latchB: new DLatch(), // Second stage
      history: [],

      reset() {
        this.latchA.reset();
        this.latchB.reset();
        this.history = [];
      },

      step(inputValue, clockEnable = true) {
        if (clockEnable) {
          // Stage A: QA_next = IN
          this.latchA.update(inputValue, true);
          
          // Stage B: QB_next = QA, OUT = QB
          const previousQA = this.latchA.Q;
          this.latchB.update(previousQA, true);
        }

        const output = this.latchB.Q;
        this.history.push({ input: inputValue, output: output });
        return output;
      }
    };
  });

  test('should initialize with reset state', () => {
    delayCircuit.reset();
    expect(delayCircuit.latchA.Q).toBe(0);
    expect(delayCircuit.latchB.Q).toBe(0);
    expect(delayCircuit.history.length).toBe(0);
  });

  test('should implement 2-cycle delay correctly', () => {
    delayCircuit.reset();
    
    // Test with simple pattern: 1,0,1,1,0,1,0,1
    const inputSequence = [1, 0, 1, 1, 0, 1, 0, 1];
    const outputs = [];

    for (const input of inputSequence) {
      const output = delayCircuit.step(input);
      outputs.push(output);
    }

    // First two outputs should be 0 (reset state)
    expect(outputs[0]).toBe(0);
    expect(outputs[1]).toBe(0);

    // From index 2 onwards: OUT[t] should equal IN[t-2]
    for (let i = 2; i < inputSequence.length; i++) {
      expect(outputs[i]).toBe(inputSequence[i - 2]);
    }

    // Expected full sequence: [0,0,1,0,1,1,0,1]
    expect(outputs).toEqual([0, 0, 1, 0, 1, 1, 0, 1]);
  });

  test('should work with random input sequences', () => {
    // Property-based test with random inputs
    for (let testRun = 0; testRun < 10; testRun++) {
      delayCircuit.reset();
      
      // Generate random input sequence of length 12
      const inputSequence = Array.from({length: 12}, () => Math.random() < 0.5 ? 1 : 0);
      const outputs = [];

      for (const input of inputSequence) {
        outputs.push(delayCircuit.step(input));
      }

      // Verify 2-cycle delay property
      expect(outputs[0]).toBe(0); // Reset state
      expect(outputs[1]).toBe(0); // Reset state

      for (let i = 2; i < inputSequence.length; i++) {
        expect(outputs[i]).toBe(inputSequence[i - 2]);
      }
    }
  });

  test('should maintain state when clock is disabled', () => {
    delayCircuit.reset();
    
    // Set up some initial state
    delayCircuit.step(1); // Input 1
    delayCircuit.step(0); // Input 0
    delayCircuit.step(1); // Input 1
    
    const stateBeforePause = {
      latchA: delayCircuit.latchA.Q,
      latchB: delayCircuit.latchB.Q
    };

    // Step with clock disabled - state should not change
    delayCircuit.step(0, false);
    delayCircuit.step(1, false);
    
    expect(delayCircuit.latchA.Q).toBe(stateBeforePause.latchA);
    expect(delayCircuit.latchB.Q).toBe(stateBeforePause.latchB);
  });

  test('should implement correct D-latch behavior', () => {
    const latch = delayCircuit.latchA;
    latch.reset();

    // Test D-latch truth table
    const testCases = [
      { D: 0, enable: true, expectedQ: 0 },
      { D: 1, enable: true, expectedQ: 1 },
      { D: 0, enable: true, expectedQ: 0 },
      { D: 1, enable: false, expectedQ: 0 }, // Should maintain previous state
      { D: 0, enable: false, expectedQ: 0 }  // Should maintain previous state
    ];

    testCases.forEach(({ D, enable, expectedQ }) => {
      latch.update(D, enable);
      expect(latch.Q).toBe(expectedQ);
    });
  });

  test('should handle edge case of all zeros input', () => {
    delayCircuit.reset();
    const inputSequence = [0, 0, 0, 0, 0, 0];
    const outputs = [];

    for (const input of inputSequence) {
      outputs.push(delayCircuit.step(input));
    }

    // All outputs should be 0
    expect(outputs).toEqual([0, 0, 0, 0, 0, 0]);
  });

  test('should handle edge case of all ones input', () => {
    delayCircuit.reset();
    const inputSequence = [1, 1, 1, 1, 1, 1];
    const outputs = [];

    for (const input of inputSequence) {
      outputs.push(delayCircuit.step(input));
    }

    // Expected: [0,0,1,1,1,1] (first two are reset, then delay kicks in)
    expect(outputs).toEqual([0, 0, 1, 1, 1, 1]);
  });
});