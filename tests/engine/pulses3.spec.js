// Test for 3-pulse timer (Level 11)
import { describe, test, expect, beforeEach } from 'vitest';

describe('3-Pulse Timer Logic', () => {
  let timer;

  beforeEach(() => {
    // Timer logic implementation
    timer = {
      Q0: 0,
      Q1: 0,
      done: false,
      output: 0,
      
      reset() {
        this.Q0 = 0;
        this.Q1 = 0;
        this.done = false;
        this.output = this.getDone() === 0 ? 1 : 0; // Y = NOT(done)
      },

      getDone() {
        return this.Q1 && this.Q0 ? 1 : 0; // done = Q1 AND Q0
      },

      step() {
        const done = this.getDone();
        const not_done = done === 0 ? 1 : 0;
        
        // Counter logic with freeze condition
        // Q0_next = Q0 XOR not_done
        // Q1_next = Q1 XOR (Q0 AND not_done)
        const Q0_next = (this.Q0 !== not_done) ? 1 : 0;
        const Q1_next = (this.Q1 !== (this.Q0 && not_done ? 1 : 0)) ? 1 : 0;
        
        this.Q0 = Q0_next;
        this.Q1 = Q1_next;
        
        // Output is high until done
        this.output = not_done;
        this.done = this.getDone() === 1;
      }
    };
  });

  test('should initialize with correct reset state', () => {
    timer.reset();
    expect(timer.Q0).toBe(0);
    expect(timer.Q1).toBe(0);
    expect(timer.output).toBe(1); // Should start with output high
    expect(timer.done).toBe(false);
  });

  test('should produce exactly 3 pulses then stop', () => {
    timer.reset();
    const outputSequence = [];
    const stateSequence = [];

    // Simulate 8 clock cycles
    for (let i = 0; i < 8; i++) {
      outputSequence.push(timer.output);
      stateSequence.push({ Q0: timer.Q0, Q1: timer.Q1, done: timer.done });
      timer.step();
    }

    // Expected output: 1,1,1,0,0,0,0,0
    expect(outputSequence.slice(0, 3)).toEqual([1, 1, 1]); // First 3 high
    expect(outputSequence.slice(3, 6)).toEqual([0, 0, 0]); // Next 3 low
    expect(outputSequence.slice(6)).toEqual([0, 0]); // Remaining low

    // Verify internal state progression
    expect(stateSequence[0]).toEqual({ Q0: 0, Q1: 0, done: false }); // 00
    expect(stateSequence[1]).toEqual({ Q0: 1, Q1: 0, done: false }); // 01  
    expect(stateSequence[2]).toEqual({ Q0: 0, Q1: 1, done: false }); // 10
    expect(stateSequence[3]).toEqual({ Q0: 1, Q1: 1, done: true });  // 11 (done)
  });

  test('should freeze at state 11 after reaching done condition', () => {
    timer.reset();
    
    // Step to done state (11)
    for (let i = 0; i < 4; i++) {
      timer.step();
    }
    
    expect(timer.Q0).toBe(1);
    expect(timer.Q1).toBe(1);
    expect(timer.done).toBe(true);
    expect(timer.output).toBe(0);
    
    // Continue stepping - should remain frozen
    const frozenState = { Q0: timer.Q0, Q1: timer.Q1, output: timer.output };
    
    for (let i = 0; i < 5; i++) {
      timer.step();
      expect(timer.Q0).toBe(frozenState.Q0);
      expect(timer.Q1).toBe(frozenState.Q1);
      expect(timer.output).toBe(frozenState.output);
    }
  });

  test('should implement correct reference equations', () => {
    // Test the reference logic equations:
    // done = Q1 AND Q0
    // not_done = NOT(done)
    // Q0_next = Q0 XOR not_done
    // Q1_next = Q1 XOR (Q0 AND not_done)
    // Y = not_done

    const testCases = [
      { Q0: 0, Q1: 0, expected: { done: 0, Q0_next: 1, Q1_next: 0, Y: 1 } },
      { Q0: 1, Q1: 0, expected: { done: 0, Q0_next: 0, Q1_next: 1, Y: 1 } },
      { Q0: 0, Q1: 1, expected: { done: 0, Q0_next: 1, Q1_next: 1, Y: 1 } },
      { Q0: 1, Q1: 1, expected: { done: 1, Q0_next: 1, Q1_next: 1, Y: 0 } }
    ];

    testCases.forEach(({ Q0, Q1, expected }) => {
      const done = (Q1 && Q0) ? 1 : 0;
      const not_done = done === 0 ? 1 : 0;
      const Q0_next = (Q0 !== not_done) ? 1 : 0;
      const Q1_next = (Q1 !== ((Q0 && not_done) ? 1 : 0)) ? 1 : 0;
      const Y = not_done;

      expect(done).toBe(expected.done);
      expect(Q0_next).toBe(expected.Q0_next);
      expect(Q1_next).toBe(expected.Q1_next);
      expect(Y).toBe(expected.Y);
    });
  });
});