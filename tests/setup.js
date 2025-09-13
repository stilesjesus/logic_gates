// Test setup for Flow Master Logic Gates
// Mock DOM elements and game state

// Mock DOM elements that the game expects
global.document = {
  getElementById: (id) => {
    const mockElement = {
      textContent: '',
      className: '',
      disabled: false,
      value: '500',
      addEventListener: () => {},
      style: {}
    };
    return mockElement;
  },
  createElement: (tag) => ({
    getContext: () => ({
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      save: () => {},
      restore: () => {},
      translate: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      fillText: () => {},
      strokeText: () => {},
      moveTo: () => {},
      lineTo: () => {}
    }),
    width: 600,
    height: 400
  })
};

// Mock canvas and context
global.HTMLCanvasElement = class {
  getContext() {
    return {
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      save: () => {},
      restore: () => {},
      translate: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      fillText: () => {},
      strokeText: () => {},
      moveTo: () => {},
      lineTo: () => {}
    };
  }
};

// Mock console methods for cleaner test output
global.console = {
  ...global.console,
  log: () => {},
  warn: () => {},
  error: () => {}
};