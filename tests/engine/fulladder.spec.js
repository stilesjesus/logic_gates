// Test for 1-bit full adder (Level 13)
import { describe, test, expect, beforeEach } from 'vitest';

describe('1-Bit Full Adder Logic', () => {
  let fullAdder;

  beforeEach(() => {
    // Full adder implementation using reference equations:
    // Sum = A XOR B XOR Cin
    // Cout = (A AND B) OR (B AND Cin) OR (A AND Cin)
    fullAdder = {
      calculate(A, B, Cin) {
        // Convert to numbers for consistent comparison
        A = A ? 1 : 0;
        B = B ? 1 : 0;
        Cin = Cin ? 1 : 0;

        // Sum = A XOR B XOR Cin (chain of XOR operations)
        const Sum = (A !== B) !== Cin ? 1 : 0;

        // Cout = (A AND B) OR (B AND Cin) OR (A AND Cin)
        const Cout = ((A && B) || (B && Cin) || (A && Cin)) ? 1 : 0;

        return { Sum, Cout };
      }
    };
  });

  test('should implement correct full adder equations', () => {
    // Test the reference equations with simple cases
    expect(fullAdder.calculate(0, 0, 0)).toEqual({ Sum: 0, Cout: 0 });
    expect(fullAdder.calculate(1, 0, 0)).toEqual({ Sum: 1, Cout: 0 });
    expect(fullAdder.calculate(0, 1, 0)).toEqual({ Sum: 1, Cout: 0 });
    expect(fullAdder.calculate(1, 1, 0)).toEqual({ Sum: 0, Cout: 1 });
  });

  test('should pass exhaustive truth table', () => {
    // Exhaustive test of all 8 possible input combinations
    const truthTable = [
      { A: 0, B: 0, Cin: 0, Sum: 0, Cout: 0 }, // 0 + 0 + 0 = 0
      { A: 0, B: 0, Cin: 1, Sum: 1, Cout: 0 }, // 0 + 0 + 1 = 1
      { A: 0, B: 1, Cin: 0, Sum: 1, Cout: 0 }, // 0 + 1 + 0 = 1
      { A: 0, B: 1, Cin: 1, Sum: 0, Cout: 1 }, // 0 + 1 + 1 = 2 (10 binary)
      { A: 1, B: 0, Cin: 0, Sum: 1, Cout: 0 }, // 1 + 0 + 0 = 1
      { A: 1, B: 0, Cin: 1, Sum: 0, Cout: 1 }, // 1 + 0 + 1 = 2 (10 binary)
      { A: 1, B: 1, Cin: 0, Sum: 0, Cout: 1 }, // 1 + 1 + 0 = 2 (10 binary)
      { A: 1, B: 1, Cin: 1, Sum: 1, Cout: 1 }  // 1 + 1 + 1 = 3 (11 binary)
    ];

    truthTable.forEach(({ A, B, Cin, Sum, Cout }) => {
      const result = fullAdder.calculate(A, B, Cin);
      expect(result.Sum).toBe(Sum);
      expect(result.Cout).toBe(Cout);
    });
  });

  test('should handle boolean and numeric inputs consistently', () => {
    // Test with boolean inputs
    expect(fullAdder.calculate(true, false, true)).toEqual({ Sum: 0, Cout: 1 });
    
    // Test with numeric inputs
    expect(fullAdder.calculate(1, 0, 1)).toEqual({ Sum: 0, Cout: 1 });
    
    // Mixed inputs should work the same
    expect(fullAdder.calculate(true, 0, 1)).toEqual({ Sum: 0, Cout: 1 });
  });

  test('should verify addition correctness', () => {
    // Verify that Sum + 2*Cout equals A + B + Cin for all cases
    const testCases = [
      [0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1],
      [1, 0, 0], [1, 0, 1], [1, 1, 0], [1, 1, 1]
    ];

    testCases.forEach(([A, B, Cin]) => {
      const { Sum, Cout } = fullAdder.calculate(A, B, Cin);
      const expectedSum = A + B + Cin;
      const actualSum = Sum + 2 * Cout;
      
      expect(actualSum).toBe(expectedSum);
    });
  });

  test('should implement XOR chain correctly for Sum', () => {
    // Test XOR chain: Sum = A XOR B XOR Cin
    // This can be computed as (A XOR B) XOR Cin

    const testXORChain = (A, B, Cin) => {
      const step1 = (A !== B) ? 1 : 0; // A XOR B
      const step2 = (step1 !== Cin) ? 1 : 0; // (A XOR B) XOR Cin
      return step2;
    };

    // Verify XOR chain matches our implementation
    for (let A = 0; A <= 1; A++) {
      for (let B = 0; B <= 1; B++) {
        for (let Cin = 0; Cin <= 1; Cin++) {
          const expected = testXORChain(A, B, Cin);
          const actual = fullAdder.calculate(A, B, Cin).Sum;
          expect(actual).toBe(expected);
        }
      }
    }
  });

  test('should implement majority function for Cout', () => {
    // Cout should be 1 when majority of inputs are 1
    // (A AND B) OR (B AND Cin) OR (A AND Cin) = majority(A, B, Cin)

    const testMajority = (A, B, Cin) => {
      const count = A + B + Cin;
      return count >= 2 ? 1 : 0;
    };

    for (let A = 0; A <= 1; A++) {
      for (let B = 0; B <= 1; B++) {
        for (let Cin = 0; Cin <= 1; Cin++) {
          const expected = testMajority(A, B, Cin);
          const actual = fullAdder.calculate(A, B, Cin).Cout;
          expect(actual).toBe(expected);
        }
      }
    }
  });

  test('should work for multi-bit addition simulation', () => {
    // Simulate 4-bit addition using multiple full adders
    const add4Bit = (A, B) => {
      let Cin = 0;
      const Sum = [];
      
      for (let i = 0; i < 4; i++) {
        const bitA = (A >> i) & 1;
        const bitB = (B >> i) & 1;
        const { Sum: bitSum, Cout } = fullAdder.calculate(bitA, bitB, Cin);
        Sum.push(bitSum);
        Cin = Cout;
      }
      
      // Convert back to number
      let result = 0;
      for (let i = 0; i < 4; i++) {
        result |= Sum[i] << i;
      }
      
      return { result, overflow: Cin };
    };

    // Test some 4-bit additions
    expect(add4Bit(3, 5)).toEqual({ result: 8, overflow: 0 }); // 3 + 5 = 8
    expect(add4Bit(7, 9)).toEqual({ result: 0, overflow: 1 }); // 7 + 9 = 16 (overflow in 4-bit)
    expect(add4Bit(15, 1)).toEqual({ result: 0, overflow: 1 }); // 15 + 1 = 16 (overflow)
  });

  test('should have symmetric behavior for A and B', () => {
    // Full adder should be symmetric in A and B
    for (let A = 0; A <= 1; A++) {
      for (let B = 0; B <= 1; B++) {
        for (let Cin = 0; Cin <= 1; Cin++) {
          const result1 = fullAdder.calculate(A, B, Cin);
          const result2 = fullAdder.calculate(B, A, Cin);
          
          expect(result1.Sum).toBe(result2.Sum);
          expect(result1.Cout).toBe(result2.Cout);
        }
      }
    }
  });
});