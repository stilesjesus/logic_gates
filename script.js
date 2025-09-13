const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const cellSize = 40;
let gridWidth = 15;
let gridHeight = 10;
let previewGate = null; // For gate placement preview

let currentLevel = -1;
let score = 0;
let grid = [];
let dragging = false;
let lastCell = null;
let flowAnimationPhase = 0;
let tutorialStep = 0;
let isTutorial = true;
let needsRedraw = true;
let selectedGateType = null;
let placedGates = [];
let maxGatesAllowed = 0;
let completedLevels = new Set();
let unlockedLevels = 1; // NORMAL MODE: Start with only tutorial unlocked

const CELL_TYPES = {
    EMPTY: 0,
    PIPE: 1,
    SOURCE: 2,
    GATE: 3,
    OUTPUT: 4,
    BLOCK: 5,
    GATE_INPUT: 6,
    GATE_OUTPUT: 7
};

// Double-buffered simulation system for stable sequential logic
class SimulationEngine {
    constructor() {
        this.reset();
    }

    reset() {
        this.currentState = new Map(); // NodeId -> {value: 0|1, powered: boolean}
        this.nextState = new Map();
        this.clockCount = 0;
        this.internalLatches = new Map(); // For SR/D latches used in reference solutions
    }

    // Get node state for current simulation step
    getNodeState(nodeId) {
        return this.currentState.get(nodeId) || { value: 0, powered: false };
    }

    // Set node state for next simulation step
    setNextNodeState(nodeId, value, powered = true) {
        this.nextState.set(nodeId, { value, powered });
    }

    // Step the simulation forward (swap buffers and advance)
    step() {
        // Swap current and next states
        const temp = this.currentState;
        this.currentState = this.nextState;
        this.nextState = temp;
        this.nextState.clear();
        
        this.clockCount++;
        return this.currentState;
    }

    // Create a node ID for grid positions
    nodeId(x, y) {
        return `${x},${y}`;
    }
}

// Internal stateful primitives (not exposed to players)
class SRLatch {
    constructor() {
        this.Q = false;
        this.Qbar = true;
    }

    update(S, R) {
        // Active-low SR latch using NAND gates
        // S and R are active-low inputs
        const Q_next = !(S && this.Qbar);
        const Qbar_next = !(R && this.Q);
        
        this.Q = Q_next;
        this.Qbar = Qbar_next;
        
        return { Q: this.Q, Qbar: this.Qbar };
    }

    reset() {
        this.Q = false;
        this.Qbar = true;
    }
}

class DLatch {
    constructor() {
        this.srLatch = new SRLatch();
    }

    update(D, enable) {
        if (enable) {
            // When enabled, set SR inputs based on D
            const S = !D; // Active-low
            const R = D;  // Active-low (inverted D)
            return this.srLatch.update(S, R);
        }
        // When not enabled, maintain current state
        return { Q: this.srLatch.Q, Qbar: this.srLatch.Qbar };
    }

    reset() {
        this.srLatch.reset();
    }
}

// Global simulation engine instance
let simEngine = new SimulationEngine();

const tutorialSteps = [
    {
        title: "Welcome to Flow Master!",
        text: "In this game, you'll learn how logic gates work by connecting flows from inputs to outputs.",
        action: null
    },
    {
        title: "Sources",
        text: "These colored squares are sources. Green means 1 (ON), Red means 0 (OFF). They provide input signals.",
        action: null
    },
    {
        title: "Logic Gates",
        text: "Logic gates have input connections on the left and output on the right. They process signals according to specific rules.",
        action: null
    },
    {
        title: "Output",
        text: "This circle is the output. Your goal is to connect the gate's output here to complete the circuit.",
        action: null
    },
    {
        title: "Drawing Connections",
        text: "Click and drag to draw connections. The path will automatically form as you drag.",
        action: null
    },
    {
        title: "Complete the Circuit",
        text: "Connect both inputs to the AND gate, then connect the gate to the output. Click 'Check Solution' when done!",
        action: null
    }
];

const levels = [
    {
        name: "OR Gate",
        gateType: "OR",
        description: "The OR gate outputs 1 when AT LEAST ONE input is 1. Like a door that opens with either key.",
        truthTable: [
            { inputs: [0, 0], output: 0 },
            { inputs: [0, 1], output: 1 },
            { inputs: [1, 0], output: 1 },
            { inputs: [1, 1], output: 1 }
        ],
        sources: [
            { x: 2, y: 3, value: 0 },
            { x: 2, y: 6, value: 1 }
        ],
        gate: { x: 7, y: 4, type: "OR" },
        output: { x: 12, y: 4 },
        blocks: []
    },
    {
        name: "NOT Gate",
        gateType: "NOT",
        description: "The NOT gate inverts the signal. Input 1 becomes 0, input 0 becomes 1. Like a light switch inverter.",
        truthTable: [
            { inputs: [0], output: 1 },
            { inputs: [1], output: 0 }
        ],
        sources: [
            { x: 2, y: 4, value: 1 }
        ],
        gate: { x: 7, y: 4, type: "NOT" },
        output: { x: 12, y: 4 },
        blocks: []
    },
    {
        name: "NAND Gate",
        gateType: "NAND",
        description: "NAND = NOT + AND. It outputs 0 only when both inputs are 1. The opposite of AND.",
        truthTable: [
            { inputs: [0, 0], output: 1 },
            { inputs: [0, 1], output: 1 },
            { inputs: [1, 0], output: 1 },
            { inputs: [1, 1], output: 0 }
        ],
        sources: [
            { x: 1, y: 3, value: 1 },
            { x: 1, y: 6, value: 1 }
        ],
        gate: { x: 7, y: 4, type: "NAND" },
        output: { x: 13, y: 4 },
        blocks: [[5,4]]
    },
    {
        name: "NOR Gate",
        gateType: "NOR",
        description: "NOR = NOT + OR. It outputs 1 only when BOTH inputs are 0. The opposite of OR.",
        truthTable: [
            { inputs: [0, 0], output: 1 },
            { inputs: [0, 1], output: 0 },
            { inputs: [1, 0], output: 0 },
            { inputs: [1, 1], output: 0 }
        ],
        sources: [
            { x: 1, y: 2, value: 0 },
            { x: 1, y: 7, value: 0 }
        ],
        gate: { x: 7, y: 4, type: "NOR" },
        output: { x: 13, y: 4 },
        blocks: [[4,4],[10,4]]
    },
    {
        name: "XOR Gate",
        gateType: "XOR",
        description: "XOR outputs 1 when inputs are DIFFERENT. Like detecting disagreement between two signals.",
        truthTable: [
            { inputs: [0, 0], output: 0 },
            { inputs: [0, 1], output: 1 },
            { inputs: [1, 0], output: 1 },
            { inputs: [1, 1], output: 0 }
        ],
        sources: [
            { x: 1, y: 2, value: 1 },
            { x: 1, y: 7, value: 0 }
        ],
        gate: { x: 7, y: 4, type: "XOR" },
        output: { x: 13, y: 4 },
        blocks: [[4,4],[10,4]]
    },
    {
        name: "Logic Puzzle 1",
        gateType: "PUZZLE",
        description: "Connect the gates to produce output 1. Route signals through multiple gates!",
        truthTable: [
            { inputs: ["A=1", "B=0"], output: 1 }
        ],
        sources: [
            { x: 1, y: 2, value: 1 },
            { x: 1, y: 7, value: 0 }
        ],
        gates: [
            { x: 5, y: 3, type: "NOT" },
            { x: 9, y: 5, type: "AND" }
        ],
        output: { x: 13, y: 5 },
        blocks: [[7,5]],
        isMultiGate: true
    },
    {
        name: "Logic Puzzle 2", 
        gateType: "PUZZLE",
        description: "Chain these gates together to get the correct output. Think about the signal flow!",
        truthTable: [
            { inputs: ["A=1", "B=1"], output: 0 }
        ],
        sources: [
            { x: 1, y: 1, value: 1 },
            { x: 1, y: 8, value: 1 }
        ],
        gates: [
            { x: 4, y: 2, type: "OR" },
            { x: 8, y: 4, type: "NOT" },
            { x: 11, y: 6, type: "AND" }
        ],
        output: { x: 13, y: 6 },
        blocks: [[6,4], [9,6]],
        isMultiGate: true
    },
    {
        name: "Logic Puzzle 3",
        gateType: "PUZZLE", 
        description: "Complex routing required! Use all gates to achieve the target output.",
        truthTable: [
            { inputs: ["A=0", "B=1", "C=1"], output: 1 }
        ],
        sources: [
            { x: 1, y: 1, value: 0 },
            { x: 1, y: 5, value: 1 },
            { x: 1, y: 8, value: 1 }
        ],
        gates: [
            { x: 4, y: 2, type: "XOR" },
            { x: 4, y: 7, type: "NAND" },
            { x: 8, y: 4, type: "OR" },
            { x: 11, y: 4, type: "NOT" }
        ],
        output: { x: 13, y: 4 },
        blocks: [[6,3], [6,6], [9,2], [9,7]],
        isMultiGate: true
    },
    {
        name: "Logic Puzzle 4",
        gateType: "PUZZLE",
        description: "Master level! Route through this complex gate network to achieve the exact output.",
        truthTable: [
            { inputs: ["A=1", "B=0", "C=1", "D=0"], output: 1 }
        ],
        sources: [
            { x: 1, y: 1, value: 1 },
            { x: 1, y: 3, value: 0 },
            { x: 1, y: 6, value: 1 },
            { x: 1, y: 8, value: 0 }
        ],
        gates: [
            { x: 4, y: 2, type: "AND" },
            { x: 4, y: 7, type: "OR" },
            { x: 7, y: 1, type: "NOT" },
            { x: 7, y: 5, type: "XOR" },
            { x: 10, y: 3, type: "NAND" }
        ],
        output: { x: 13, y: 4 },
        blocks: [[5,5], [8,3], [8,7], [11,1], [11,7]],
        isMultiGate: true
    },
    {
        // Level 10 - 2-Bit Counter
        name: "Challenge: 2-Bit Counter",
        gateType: "BUILD",
        description: "Build a 2-bit synchronous counter: 00→01→10→11→00... Use XOR gates for the counting logic. Q0_next = NOT(Q0), Q1_next = Q1 XOR Q0.",
        truthTable: [
            { inputs: ["Clock Edge"], output: "Sequence: 00→01→10→11→00..." }
        ],
        sources: [
            { x: 1, y: 10, value: 1, label: "Clock" }
        ],
        outputs: [
            { x: 28, y: 8, label: "Q0" },
            { x: 28, y: 12, label: "Q1" }
        ],
        availableGates: ["AND", "OR", "NOT", "XOR", "NAND", "NOR"],
        maxGates: 8,
        gridWidth: 30,
        gridHeight: 20,
        isBuildChallenge: true,
        supportsClock: true,
        levelChecker: 'counter2bit'
    },
    {
        // Level 11 - 3-Pulse Timer
        name: "Challenge: 3-Pulse Timer",
        gateType: "BUILD",
        description: "Build a timer that outputs exactly 3 pulses then stops: Y=1,1,1,0,0,0... Count to state 11 then freeze. Use: done = Q1 AND Q0, Y = NOT(done).",
        truthTable: [
            { inputs: ["Clock"], output: "Exactly 3 pulses: 1,1,1,0,0,0..." }
        ],
        sources: [
            { x: 1, y: 10, value: 1, label: "Clock" }
        ],
        outputs: [
            { x: 28, y: 10, label: "Output" }
        ],
        availableGates: ["AND", "OR", "NOT", "XOR", "NAND", "NOR"],
        maxGates: 8,
        gridWidth: 30,
        gridHeight: 20,
        isBuildChallenge: true,
        supportsClock: true,
        levelChecker: 'timer3pulse'
    },
    {
        // Level 12 - 2-Cycle Delay
        name: "Challenge: 2-Cycle Delay",
        gateType: "BUILD",
        description: "Build a 2-cycle delay circuit: OUT(t) = IN(t-2). Chain two D-latches in series. Each D-latch can be built with NAND + NOT gates.",
        truthTable: [
            { inputs: ["Input"], output: "Output delayed by 2 cycles" }
        ],
        sources: [
            { x: 1, y: 8, value: 1, label: "Input" },
            { x: 1, y: 12, value: 1, label: "Clock" }
        ],
        outputs: [
            { x: 28, y: 10, label: "Output" }
        ],
        availableGates: ["AND", "OR", "NOT", "XOR", "NAND", "NOR"],
        maxGates: 6,
        gridWidth: 30,
        gridHeight: 20,
        isBuildChallenge: true,
        supportsClock: true,
        levelChecker: 'delay2cycle'
    },
    {
        // Level 13 - 1-Bit Full Adder
        name: "Challenge: 1-Bit Full Adder",
        gateType: "BUILD", 
        description: "Build a 1-bit full adder: A + B + Cin → Sum, Cout. Sum = A XOR B XOR Cin. Cout = (A AND B) OR (B AND Cin) OR (A AND Cin).",
        truthTable: [
            { inputs: ["A=0,B=0,Cin=0"], output: "Sum=0,Cout=0" },
            { inputs: ["A=0,B=0,Cin=1"], output: "Sum=1,Cout=0" },
            { inputs: ["A=0,B=1,Cin=0"], output: "Sum=1,Cout=0" },
            { inputs: ["A=0,B=1,Cin=1"], output: "Sum=0,Cout=1" },
            { inputs: ["A=1,B=0,Cin=0"], output: "Sum=1,Cout=0" },
            { inputs: ["A=1,B=0,Cin=1"], output: "Sum=0,Cout=1" },
            { inputs: ["A=1,B=1,Cin=0"], output: "Sum=0,Cout=1" },
            { inputs: ["A=1,B=1,Cin=1"], output: "Sum=1,Cout=1" }
        ],
        sources: [
            { x: 1, y: 6, value: 1, label: "A" },
            { x: 1, y: 10, value: 0, label: "B" },
            { x: 1, y: 14, value: 0, label: "Cin" }
        ],
        outputs: [
            { x: 28, y: 8, label: "Sum" },
            { x: 28, y: 12, label: "Cout" }
        ],
        availableGates: ["AND", "OR", "NOT", "XOR", "NAND", "NOR"],
        maxGates: 10,
        gridWidth: 30,
        gridHeight: 20,
        isBuildChallenge: true,
        levelChecker: 'fulladder'
    }
];

const tutorialLevel = {
    name: "Tutorial - AND Gate",
    gateType: "AND",
    description: "The AND gate outputs 1 only when BOTH inputs are 1. Think of it like a door that needs two keys to open.",
    truthTable: [
        { inputs: [0, 0], output: 0 },
        { inputs: [0, 1], output: 0 },
        { inputs: [1, 0], output: 0 },
        { inputs: [1, 1], output: 1 }
    ],
    sources: [
        { x: 2, y: 3, value: 1 },
        { x: 2, y: 6, value: 1 }
    ],
    gate: { x: 7, y: 4, type: "AND" },
    output: { x: 12, y: 4 },
    blocks: []
};

function initGrid() {
    grid = [];
    placedGates = [];
    selectedGateType = null;
    
    for (let y = 0; y < gridHeight; y++) {
        grid[y] = [];
        for (let x = 0; x < gridWidth; x++) {
            grid[y][x] = { 
                type: CELL_TYPES.EMPTY, 
                powered: false, 
                value: 0,
                connections: new Set()
            };
        }
    }

    let level;
    if (currentLevel === -1 || isTutorial) {
        level = tutorialLevel;
    } else {
        level = levels[currentLevel];
    }
    
    level.sources.forEach(source => {
        grid[source.y][source.x] = { 
            type: CELL_TYPES.SOURCE, 
            powered: true, 
            value: source.value,
            connections: new Set(),
            label: source.label || ''
        };
    });

    if (level.isBuildChallenge) {
        maxGatesAllowed = level.maxGates;
        if (level.outputs) {
            level.outputs.forEach(output => {
                grid[output.y][output.x] = { 
                    type: CELL_TYPES.OUTPUT, 
                    powered: false, 
                    value: 0,
                    connections: new Set(),
                    label: output.label || ''
                };
            });
        } else {
            grid[level.output.y][level.output.x] = { 
                type: CELL_TYPES.OUTPUT, 
                powered: false, 
                value: 0,
                connections: new Set(),
                label: level.output.label || ''
            };
        }
    } else if (level.isMultiGate) {
        // Multi-gate puzzle levels
        level.gates.forEach(gate => {
            setupGate(gate);
        });
        
        grid[level.output.y][level.output.x] = { 
            type: CELL_TYPES.OUTPUT, 
            powered: false, 
            value: 0,
            connections: new Set()
        };
    } else {
        // Single gate levels (including tutorial)
        setupGate(level.gate);
        const outputPos = level.outputs ? level.outputs[0] : level.output;
        grid[outputPos.y][outputPos.x] = { 
            type: CELL_TYPES.OUTPUT, 
            powered: false, 
            value: 0,
            connections: new Set()
        };
    }

    if (level.blocks) {
        level.blocks.forEach(block => {
            grid[block[1]][block[0]] = { 
                type: CELL_TYPES.BLOCK, 
                powered: false, 
                value: 0,
                connections: new Set()
            };
        });
    }
}

function setupGate(gate) {
    // Validate position first
    if (!isValidPosition(gate.x, gate.y)) {
        console.warn(`Invalid gate position: ${gate.x}, ${gate.y}`);
        return;
    }

    // Main gate cell
    grid[gate.y][gate.x] = { 
        type: CELL_TYPES.GATE, 
        powered: false, 
        value: 0,
        gateType: gate.type,
        inputs: [],
        connections: new Set()
    };

    // Gate input connectors
    if (gate.type === 'NOT') {
        // Single input for NOT gate (left side)
        if (isValidPosition(gate.x - 1, gate.y)) {
            grid[gate.y][gate.x - 1] = {
                type: CELL_TYPES.GATE_INPUT,
                powered: false,
                value: 0,
                gateX: gate.x,
                gateY: gate.y,
                inputIndex: 0,
                connections: new Set()
            };
        }
    } else {
        // Two inputs for other gates (upper-left and lower-left)
        if (isValidPosition(gate.x - 1, gate.y - 1)) {
            grid[gate.y - 1][gate.x - 1] = {
                type: CELL_TYPES.GATE_INPUT,
                powered: false,
                value: 0,
                gateX: gate.x,
                gateY: gate.y,
                inputIndex: 0,
                connections: new Set()
            };
        }
        if (isValidPosition(gate.x - 1, gate.y + 1)) {
            grid[gate.y + 1][gate.x - 1] = {
                type: CELL_TYPES.GATE_INPUT,
                powered: false,
                value: 0,
                gateX: gate.x,
                gateY: gate.y,
                inputIndex: 1,
                connections: new Set()
            };
        }
    }

    // Gate output connector (right side)
    if (isValidPosition(gate.x + 1, gate.y)) {
        grid[gate.y][gate.x + 1] = {
            type: CELL_TYPES.GATE_OUTPUT,
            powered: false,
            value: 0,
            gateX: gate.x,
            gateY: gate.y,
            connections: new Set()
        };
    }
}

function placeGateFromSelector(x, y) {
    if (!selectedGateType) return false;
    
    if (placedGates.length >= maxGatesAllowed) {
        showMessage("Maximum number of gates placed!", "error");
        return false;
    }
    
    if (selectedGateType === 'NOT') {
        if (!isValidPosition(x-1,y) || !isValidPosition(x+1,y)) return false;
        if (grid[y][x].type !== CELL_TYPES.EMPTY || 
            grid[y][x-1].type !== CELL_TYPES.EMPTY || 
            grid[y][x+1].type !== CELL_TYPES.EMPTY) {
            return false;
        }
    } else {
        if (!isValidPosition(x-1,y-1) || !isValidPosition(x-1,y+1) || !isValidPosition(x+1,y)) return false;
        if (grid[y][x].type !== CELL_TYPES.EMPTY ||
            grid[y-1][x-1].type !== CELL_TYPES.EMPTY ||
            grid[y+1][x-1].type !== CELL_TYPES.EMPTY ||
            grid[y][x+1].type !== CELL_TYPES.EMPTY) {
            return false;
        }
    }
    
    grid[y][x] = {
        type: CELL_TYPES.GATE, 
        gateType: selectedGateType,
        powered: false, 
        value: 0, 
        inputs: [], 
        connections: new Set()
    };
    
    if (selectedGateType === 'NOT') {
        grid[y][x-1] = {
            type: CELL_TYPES.GATE_INPUT, 
            gateX: x, 
            gateY: y, 
            inputIndex: 0,
            powered: false, 
            value: 0, 
            connections: new Set()
        };
    } else {
        grid[y-1][x-1] = {
            type: CELL_TYPES.GATE_INPUT, 
            gateX: x, 
            gateY: y, 
            inputIndex: 0,
            powered: false, 
            value: 0, 
            connections: new Set()
        };
        grid[y+1][x-1] = {
            type: CELL_TYPES.GATE_INPUT, 
            gateX: x, 
            gateY: y, 
            inputIndex: 1,
            powered: false, 
            value: 0, 
            connections: new Set()
        };
    }
    
    grid[y][x+1] = {
        type: CELL_TYPES.GATE_OUTPUT, 
        gateX: x, 
        gateY: y,
        powered: false, 
        value: 0, 
        connections: new Set()
    };
    
    placedGates.push({ x: x, y: y, type: selectedGateType });
    updateBuildInfo();
    updateFlow();
    needsRedraw = true;
    showMessage(`${selectedGateType} gate placed!`, "");
    return true;
}

function removeGateFromBuild(x, y) {
    if (!isValidPosition(x, y)) return false;
    
    const cell = grid[y][x];
    if (cell.type === CELL_TYPES.GATE) {
        grid[y][x] = { type: CELL_TYPES.EMPTY, powered: false, value: 0, connections: new Set() };
        
        if (cell.gateType === 'NOT') {
            if (isValidPosition(x - 1, y)) {
                grid[y][x - 1] = { type: CELL_TYPES.EMPTY, powered: false, value: 0, connections: new Set() };
            }
        } else {
            if (isValidPosition(x - 1, y - 1)) {
                grid[y - 1][x - 1] = { type: CELL_TYPES.EMPTY, powered: false, value: 0, connections: new Set() };
            }
            if (isValidPosition(x - 1, y + 1)) {
                grid[y + 1][x - 1] = { type: CELL_TYPES.EMPTY, powered: false, value: 0, connections: new Set() };
            }
        }
        
        if (isValidPosition(x + 1, y)) {
            grid[y][x + 1] = { type: CELL_TYPES.EMPTY, powered: false, value: 0, connections: new Set() };
        }
        
        placedGates = placedGates.filter(g => !(g.x === x && g.y === y));
        updateBuildInfo();
        updateFlow();
        needsRedraw = true;
        showMessage("Gate removed!", "");
        return true;
    }
    return false;
}

function updateBuildInfo() {
    if (!levels[currentLevel] || !levels[currentLevel].isBuildChallenge) return;
    document.getElementById('gatesUsed').textContent = placedGates.length;
    document.getElementById('maxGates').textContent = levels[currentLevel].maxGates;
}

function drawGrid() {
    const currentCellSize = window.currentCellSize || cellSize;
    
    ctx.fillStyle = '#0a1929';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 1;
    for (let x = 0; x <= gridWidth; x++) {
        ctx.beginPath();
        ctx.moveTo(x * currentCellSize, 0);
        ctx.lineTo(x * currentCellSize, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= gridHeight; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * currentCellSize);
        ctx.lineTo(canvas.width, y * currentCellSize);
        ctx.stroke();
    }

    // Draw cells
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const cell = grid[y][x];
            const px = x * currentCellSize;
            const py = y * currentCellSize;

            switch (cell.type) {
                case CELL_TYPES.PIPE:
                    drawPipe(px, py, cell, currentCellSize);
                    break;
                case CELL_TYPES.SOURCE:
                    drawSource(px, py, cell.value, cell.powered, currentCellSize);
                    break;
                case CELL_TYPES.GATE:
                    drawGate(px, py, cell, currentCellSize);
                    break;
                case CELL_TYPES.GATE_INPUT:
                    drawGateConnector(px, py, cell, 'input', currentCellSize);
                    break;
                case CELL_TYPES.GATE_OUTPUT:
                    drawGateConnector(px, py, cell, 'output', currentCellSize);
                    break;
                case CELL_TYPES.OUTPUT:
                    drawOutput(px, py, cell.powered, cell.value, currentCellSize);
                    break;
                case CELL_TYPES.BLOCK:
                    drawBlock(px, py, currentCellSize);
                    break;
            }
        }
    }

    // Draw gate placement preview
    if (previewGate && selectedGateType) {
        drawGatePreview(previewGate.x * currentCellSize, previewGate.y * currentCellSize, selectedGateType, currentCellSize);
    }
}

function drawGatePreview(x, y, gateType) {
    const center = cellSize / 2;
    
    ctx.save();
    ctx.globalAlpha = 0.5; // Make preview semi-transparent
    ctx.translate(x + center, y + center);
    
    // Preview background
    ctx.fillStyle = '#00d4ff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    
    ctx.beginPath();
    
    switch(gateType) {
        case 'AND':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.lineTo(-2, -center + 8);
            ctx.arc(-2, 0, center - 8, -Math.PI/2, Math.PI/2);
            ctx.lineTo(-center + 8, center - 8);
            ctx.closePath();
            break;
            
        case 'OR':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.quadraticCurveTo(-2, -center + 8, center - 8, 0);
            ctx.quadraticCurveTo(-2, center - 8, -center + 8, center - 8);
            ctx.quadraticCurveTo(-center + 18, 0, -center + 8, -center + 8);
            break;
            
        case 'NOT':
            ctx.moveTo(-center + 8, -12);
            ctx.lineTo(center - 12, 0);
            ctx.lineTo(-center + 8, 12);
            ctx.closePath();
            break;
            
        case 'NAND':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.lineTo(-2, -center + 8);
            ctx.arc(-2, 0, center - 8, -Math.PI/2, Math.PI/2);
            ctx.lineTo(-center + 8, center - 8);
            ctx.closePath();
            break;
            
        case 'NOR':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.quadraticCurveTo(-2, -center + 8, center - 8, 0);
            ctx.quadraticCurveTo(-2, center - 8, -center + 8, center - 8);
            ctx.quadraticCurveTo(-center + 18, 0, -center + 8, -center + 8);
            break;
            
        case 'XOR':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.quadraticCurveTo(-2, -center + 8, center - 8, 0);
            ctx.quadraticCurveTo(-2, center - 8, -center + 8, center - 8);
            ctx.quadraticCurveTo(-center + 18, 0, -center + 8, -center + 8);
            break;
    }
    
    ctx.fill();
    ctx.stroke();
    
    // Draw gate label
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    
    if (gateType !== 'NOT') {
        ctx.strokeText(gateType, -8, 0);
        ctx.fillText(gateType, -8, 0);
    }
    
    ctx.restore();
}

function drawPipe(x, y, cell) {
    const center = cellSize / 2;
    const pipeWidth = cell.powered ? 8 : 6;
    
    let pipeColor = '#444';
    if (cell.powered) {
        pipeColor = cell.value === 1 ? '#00ff00' : '#ff4444';
    }
    
    ctx.strokeStyle = pipeColor;
    ctx.lineWidth = pipeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    const connections = Array.from(cell.connections);
    
    if (connections.length === 0) {
        ctx.beginPath();
        ctx.arc(x + center, y + center, pipeWidth/2, 0, Math.PI * 2);
        ctx.fill();
    } else {
        connections.forEach(dir => {
            ctx.beginPath();
            ctx.moveTo(x + center, y + center);
            
            switch(dir) {
                case 'up': ctx.lineTo(x + center, y); break;
                case 'down': ctx.lineTo(x + center, y + cellSize); break;
                case 'left': ctx.lineTo(x, y + center); break;
                case 'right': ctx.lineTo(x + cellSize, y + center); break;
            }
            ctx.stroke();
        });
    }
}

function drawSource(x, y, value, powered) {
    const gradient = ctx.createLinearGradient(x, y, x, y + cellSize);
    if (value) {
        gradient.addColorStop(0, '#00ff00');
        gradient.addColorStop(1, '#00cc00');
    } else {
        gradient.addColorStop(0, '#ff4444');
        gradient.addColorStop(1, '#cc0000');
    }
    
    ctx.fillStyle = gradient;
    ctx.fillRect(x + 5, y + 5, cellSize - 10, cellSize - 10);
    
    ctx.fillStyle = '#000';
    ctx.font = 'bold 20px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(value.toString(), x + cellSize/2, y + cellSize/2);
    
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 5, y + 5, cellSize - 10, cellSize - 10);
}

function drawGate(x, y, cell) {
    const gate = cell.gateType;
    const powered = cell.powered;
    const center = cellSize / 2;
    
    ctx.save();
    ctx.translate(x + center, y + center);
    
    if (powered) {
        ctx.fillStyle = cell.value === 1 ? '#00cc88' : '#cc4444';
    } else {
        ctx.fillStyle = '#2d3748';
    }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    
    ctx.beginPath();
    
    switch(gate) {
        case 'AND':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.lineTo(-2, -center + 8);
            ctx.arc(-2, 0, center - 8, -Math.PI/2, Math.PI/2);
            ctx.lineTo(-center + 8, center - 8);
            ctx.closePath();
            break;
            
        case 'OR':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.quadraticCurveTo(-2, -center + 8, center - 8, 0);
            ctx.quadraticCurveTo(-2, center - 8, -center + 8, center - 8);
            ctx.quadraticCurveTo(-center + 18, 0, -center + 8, -center + 8);
            break;
            
        case 'NOT':
            ctx.moveTo(-center + 8, -12);
            ctx.lineTo(center - 12, 0);
            ctx.lineTo(-center + 8, 12);
            ctx.closePath();
            break;
            
        case 'NAND':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.lineTo(-2, -center + 8);
            ctx.arc(-2, 0, center - 8, -Math.PI/2, Math.PI/2);
            ctx.lineTo(-center + 8, center - 8);
            ctx.closePath();
            break;
            
        case 'NOR':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.quadraticCurveTo(-2, -center + 8, center - 8, 0);
            ctx.quadraticCurveTo(-2, center - 8, -center + 8, center - 8);
            ctx.quadraticCurveTo(-center + 18, 0, -center + 8, -center + 8);
            break;
            
        case 'XOR':
            ctx.moveTo(-center + 8, -center + 8);
            ctx.quadraticCurveTo(-2, -center + 8, center - 8, 0);
            ctx.quadraticCurveTo(-2, center - 8, -center + 8, center - 8);
            ctx.quadraticCurveTo(-center + 18, 0, -center + 8, -center + 8);
            break;
    }
    
    ctx.fill();
    ctx.stroke();
    
    if (gate === 'NAND' || gate === 'NOR') {
        ctx.beginPath();
        ctx.arc(center - 8, 0, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    
    if (gate === 'XOR') {
        ctx.beginPath();
        ctx.moveTo(-center + 2, -center + 8);
        ctx.quadraticCurveTo(-center + 12, 0, -center + 2, center - 8);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();
    }
    
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    
    if (gate !== 'NOT') {
        ctx.strokeText(gate, -8, 0);
        ctx.fillText(gate, -8, 0);
    }
    
    if (powered) {
        ctx.fillStyle = cell.value === 1 ? '#00ff00' : '#ff4444';
        ctx.font = 'bold 16px Arial';
        ctx.strokeText(cell.value.toString(), 8, -8);
        ctx.fillText(cell.value.toString(), 8, -8);
    }
    
    ctx.restore();
}

function drawGateConnector(x, y, cell, type) {
    const powered = cell.powered;
    
    ctx.beginPath();
    ctx.arc(x + cellSize/2, y + cellSize/2, 6, 0, Math.PI * 2);
    
    if (powered) {
        ctx.fillStyle = cell.value === 1 ? '#00ff00' : '#ff4444';
    } else {
        ctx.fillStyle = '#666';
    }
    ctx.fill();
    
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    if (powered) {
        ctx.fillStyle = '#000';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cell.value.toString(), x + cellSize/2, y + cellSize/2);
    }
}

function drawOutput(x, y, powered, value) {
    const gradient = ctx.createRadialGradient(
        x + cellSize/2, y + cellSize/2, 0,
        x + cellSize/2, y + cellSize/2, cellSize/3
    );
    
    if (powered) {
        if (value) {
            gradient.addColorStop(0, '#00ff00');
            gradient.addColorStop(1, '#00cc00');
        } else {
            gradient.addColorStop(0, '#ff4444');
            gradient.addColorStop(1, '#cc0000');
        }
    } else {
        gradient.addColorStop(0, '#555');
        gradient.addColorStop(1, '#333');
    }
    
    ctx.beginPath();
    ctx.arc(x + cellSize/2, y + cellSize/2, cellSize/3, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    if (powered) {
        ctx.fillStyle = '#000';
        ctx.font = 'bold 16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(value.toString(), x + cellSize/2, y + cellSize/2);
    }
}

function drawBlock(x, y) {
    ctx.fillStyle = '#444';
    ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
    
    ctx.strokeStyle = '#666';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
    
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 8);
    ctx.lineTo(x + cellSize - 8, y + cellSize - 8);
    ctx.moveTo(x + cellSize - 8, y + 8);
    ctx.lineTo(x + 8, y + cellSize - 8);
    ctx.stroke();
}

function getGridCoordinates(e) {
    const currentCellSize = window.currentCellSize || cellSize;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.floor(((e.clientX - rect.left) * scaleX) / currentCellSize);
    const y = Math.floor(((e.clientY - rect.top) * scaleY) / currentCellSize);
    return { x, y };
}

function isValidPosition(x, y) {
    return x >= 0 && x < gridWidth && y >= 0 && y < gridHeight;
}

function canPlacePipe(x, y) {
    if (!isValidPosition(x, y)) return false;
    const cell = grid[y][x];
    return cell.type === CELL_TYPES.EMPTY || cell.type === CELL_TYPES.PIPE;
}

function placePipe(x, y) {
    if (!canPlacePipe(x, y)) return;
    
    const cell = grid[y][x];
    cell.type = CELL_TYPES.PIPE;
    
    updateConnections(x, y);
    updateFlow();
    needsRedraw = true;
}

function removePipe(x, y) {
    if (!isValidPosition(x, y)) return;
    
    const cell = grid[y][x];
    if (cell.type === CELL_TYPES.PIPE) {
        cell.type = CELL_TYPES.EMPTY;
        cell.powered = false;
        cell.value = 0;
        cell.connections.clear();
        
        const neighbors = [
            {x: x, y: y-1, dir: 'down'},
            {x: x, y: y+1, dir: 'up'},
            {x: x-1, y: y, dir: 'right'},
            {x: x+1, y: y, dir: 'left'}
        ];
        
        neighbors.forEach(n => {
            if (isValidPosition(n.x, n.y)) {
                const neighborCell = grid[n.y][n.x];
                if (neighborCell.type === CELL_TYPES.PIPE) {
                    neighborCell.connections.delete(n.dir);
                }
            }
        });
        
        updateFlow();
        needsRedraw = true;
    }
}

function updateConnections(x, y) {
    const cell = grid[y][x];
    if (cell.type !== CELL_TYPES.PIPE) return;
    
    cell.connections.clear();
    
    const checks = [
        {dx: 0, dy: -1, dir: 'up', oppDir: 'down'},
        {dx: 0, dy: 1, dir: 'down', oppDir: 'up'},
        {dx: -1, dy: 0, dir: 'left', oppDir: 'right'},
        {dx: 1, dy: 0, dir: 'right', oppDir: 'left'}
    ];
    
    checks.forEach(check => {
        const nx = x + check.dx;
        const ny = y + check.dy;
        
        if (isValidPosition(nx, ny)) {
            const neighbor = grid[ny][nx];
            
            if (neighbor.type === CELL_TYPES.PIPE) {
                cell.connections.add(check.dir);
                neighbor.connections.add(check.oppDir);
            }
            else if (neighbor.type === CELL_TYPES.SOURCE ||
                     neighbor.type === CELL_TYPES.GATE_INPUT ||
                     neighbor.type === CELL_TYPES.GATE_OUTPUT ||
                     neighbor.type === CELL_TYPES.OUTPUT) {
                cell.connections.add(check.dir);
            }
        }
    });
}

// Add state storage for feedback loops
let gateStates = new Map(); // Store previous gate states for feedback
let simulationStep = 0;
let clockSystem = null;
let sequentialElements = new Map(); // Store flip-flops and memory elements
let ledDisplay = null;
let terminal = null;

// Clock System for Sequential Logic
class ClockGenerator {
    constructor() {
        this.frequency = 2; // Hz (500ms period)
        this.state = false;
        this.cycleCount = 0;
        this.autoMode = false;
        this.intervalId = null;
        this.observers = new Set();
    }

    step() {
        this.state = !this.state;
        if (this.state) { // Rising edge
            this.cycleCount++;
            this.updateClockDisplay();
            this.notifyObservers('rising');
        } else { // Falling edge
            this.notifyObservers('falling');
        }
        this.updateClockState();
        logToTerminal(`Clock ${this.state ? 'HIGH' : 'LOW'} - Cycle: ${this.cycleCount}`);
    }

    startAuto() {
        this.autoMode = true;
        this.intervalId = setInterval(() => {
            this.step();
        }, 1000 / (this.frequency * 2)); // Half period for each edge
    }

    stopAuto() {
        this.autoMode = false;
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
    }

    reset() {
        this.stopAuto();
        this.state = false;
        this.cycleCount = 0;
        this.updateClockDisplay();
        this.updateClockState();
        sequentialElements.clear();
        gateStates.clear();
        logToTerminal('Clock system reset');
    }

    setFrequency(freq) {
        this.frequency = freq;
        if (this.autoMode) {
            this.stopAuto();
            this.startAuto();
        }
    }

    addObserver(observer) {
        this.observers.add(observer);
    }

    notifyObservers(edge) {
        this.observers.forEach(observer => {
            if (typeof observer === 'function') {
                observer(this.state, edge);
            }
        });
    }

    updateClockDisplay() {
        const clockCountEl = document.getElementById('clockCount');
        if (clockCountEl) clockCountEl.textContent = this.cycleCount;
    }

    updateClockState() {
        const clockStateEl = document.getElementById('clockState');
        if (clockStateEl) clockStateEl.textContent = this.state ? 'HIGH' : 'LOW';
    }
}

// Sequential Logic Elements
class DFlipFlop {
    constructor(id) {
        this.id = id;
        this.Q = false;
        this.Qbar = true;
        this.previousClock = false;
        this.D = false;
        this.setupTime = 5; // nanoseconds
        this.holdTime = 3;
    }

    update(D, clock, enable = true) {
        // Edge detection for rising edge triggered
        if (clock && !this.previousClock && enable) {
            this.D = D;
            this.Q = D;
            this.Qbar = !D;
            logToTerminal(`D-FF ${this.id}: D=${D ? 1 : 0} → Q=${this.Q ? 1 : 0}`);
        }
        this.previousClock = clock;
        return { Q: this.Q, Qbar: this.Qbar };
    }

    getState() {
        return { Q: this.Q, Qbar: this.Qbar, D: this.D };
    }

    reset() {
        this.Q = false;
        this.Qbar = true;
        this.previousClock = false;
        this.D = false;
    }
}

class TFlipFlop {
    constructor(id) {
        this.id = id;
        this.Q = false;
        this.Qbar = true;
        this.previousClock = false;
        this.T = false;
    }

    update(T, clock, enable = true) {
        if (clock && !this.previousClock && enable) {
            this.T = T;
            if (T) {
                this.Q = !this.Q;
                this.Qbar = !this.Q;
                logToTerminal(`T-FF ${this.id}: Toggle → Q=${this.Q ? 1 : 0}`);
            }
        }
        this.previousClock = clock;
        return { Q: this.Q, Qbar: this.Qbar };
    }

    getState() {
        return { Q: this.Q, Qbar: this.Qbar, T: this.T };
    }

    reset() {
        this.Q = false;
        this.Qbar = true;
        this.previousClock = false;
        this.T = false;
    }
}

// LED Display System
class LEDDisplaySystem {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.ledSize = 25;
        this.spacing = 40;
        this.states = [false, false]; // 2-bit display
    }

    drawLED(x, y, state, label) {
        const centerX = x * this.spacing + this.ledSize;
        const centerY = y * this.spacing + this.ledSize;

        // LED body
        this.ctx.beginPath();
        this.ctx.arc(centerX, centerY, this.ledSize/2, 0, 2 * Math.PI);

        if (state) {
            // Active LED with glow effect
            this.ctx.fillStyle = '#ff4444';
            this.ctx.shadowBlur = 15;
            this.ctx.shadowColor = '#ff4444';
            this.ctx.fill();

            // Inner highlight for 3D effect
            this.ctx.beginPath();
            this.ctx.arc(centerX - 5, centerY - 5, this.ledSize/4, 0, 2 * Math.PI);
            this.ctx.fillStyle = '#ffffff';
            this.ctx.shadowBlur = 0;
            this.ctx.fill();
        } else {
            // Inactive LED
            this.ctx.fillStyle = '#333333';
            this.ctx.shadowBlur = 0;
            this.ctx.fill();
            
            // Border
            this.ctx.strokeStyle = '#666666';
            this.ctx.lineWidth = 2;
            this.ctx.stroke();
        }

        // Label
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = '12px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.shadowBlur = 0;
        this.ctx.fillText(label, centerX, centerY + this.ledSize + 15);
    }

    update(bit0, bit1) {
        this.states = [bit0, bit1];
        
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw LEDs
        this.drawLED(1, 1, bit1, 'Bit 1 (MSB)');
        this.drawLED(3, 1, bit0, 'Bit 0 (LSB)');
        
        // Update displays
        const binaryValue = (bit1 ? '1' : '0') + (bit0 ? '1' : '0');
        const decimalValue = (bit1 ? 2 : 0) + (bit0 ? 1 : 0);
        
        document.getElementById('binaryValue').textContent = binaryValue;
        document.getElementById('decimalValue').textContent = decimalValue;
    }
}

// Terminal System
class TerminalSystem {
    constructor(terminalId) {
        this.terminal = document.getElementById(terminalId);
        this.maxLines = 15;
    }

    log(message) {
        const timestamp = new Date().toLocaleTimeString();
        const line = document.createElement('div');
        line.textContent = `[${timestamp}] ${message}`;
        this.terminal.appendChild(line);
        
        // Remove old lines if too many
        while (this.terminal.children.length > this.maxLines) {
            this.terminal.removeChild(this.terminal.firstChild);
        }
        
        // Scroll to bottom
        this.terminal.scrollTop = this.terminal.scrollHeight;
    }

    clear() {
        this.terminal.innerHTML = '<div>Logic Circuit Simulator v1.0</div><div>Ready for simulation...</div>';
    }
}

// Global terminal logging function
function logToTerminal(message) {
    if (terminal) {
        terminal.log(message);
    }
}

function updateFlow() {
    let level;
    if (currentLevel === -1 || isTutorial) {
        level = tutorialLevel;
    } else {
        level = levels[currentLevel];
    }

    // For build levels, support feedback simulation
    if (level.isBuildChallenge) {
        updateFlowWithFeedback();
    } else {
        updateFlowBasic();
    }
}

function updateFlowBasic() {
    // Original flow logic for non-build levels
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const cell = grid[y][x];
            if (cell.type !== CELL_TYPES.SOURCE) {
                cell.powered = false;
                cell.value = 0;
            }
        }
    }

    let level;
    if (currentLevel === -1 || isTutorial) {
        level = tutorialLevel;
    } else {
        level = levels[currentLevel];
    }

    // Reset gate inputs for all gates
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const cell = grid[y][x];
            if (cell.type === CELL_TYPES.GATE) {
                cell.inputs = [];
            }
        }
    }

    // Step 1: Propagate from sources
    level.sources.forEach(source => {
        const visited = new Set();
        propagateFlow(source.x, source.y, source.value, visited);
    });

    // Step 2: Update gates and propagate their outputs (multiple passes for chaining)
    for (let pass = 0; pass < 5; pass++) {
        let anyChanges = false;
        
        // Update all gate logic
        for (let y = 0; y < gridHeight; y++) {
            for (let x = 0; x < gridWidth; x++) {
                const cell = grid[y][x];
                if (cell.type === CELL_TYPES.GATE) {
                    const oldPowered = cell.powered;
                    const oldValue = cell.value;
                    updateSingleGateLogic(cell);
                    
                    if (oldPowered !== cell.powered || oldValue !== cell.value) {
                        anyChanges = true;
                    }
                }
            }
        }
        
        // Propagate from all powered gate outputs
        for (let y = 0; y < gridHeight; y++) {
            for (let x = 0; x < gridWidth; x++) {
                const cell = grid[y][x];
                if (cell.type === CELL_TYPES.GATE && cell.powered) {
                    // Update gate output connector
                    if (isValidPosition(x + 1, y)) {
                        const gateOutputCell = grid[y][x + 1];
                        if (gateOutputCell && gateOutputCell.type === CELL_TYPES.GATE_OUTPUT) {
                            gateOutputCell.powered = true;
                            gateOutputCell.value = cell.value;
                            
                            // Propagate from gate output
                            const visited = new Set();
                            propagateFromGateOutput(x + 1, y, cell.value, visited);
                        }
                    }
                }
            }
        }
        
        // If no changes occurred, we're done
        if (!anyChanges) break;
    }
}

function updateFlowWithFeedback() {
    // Advanced flow simulation supporting feedback loops and sequential elements
    
    // Store current gate states before update
    const currentStates = new Map();
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const cell = grid[y][x];
            if (cell.type === CELL_TYPES.GATE) {
                const key = `${x},${y}`;
                currentStates.set(key, {
                    powered: cell.powered,
                    value: cell.value,
                    inputs: [...(cell.inputs || [])]
                });
            }
        }
    }

    // Reset all non-source cells
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const cell = grid[y][x];
            if (cell.type !== CELL_TYPES.SOURCE) {
                cell.powered = false;
                cell.value = 0;
                if (cell.type === CELL_TYPES.GATE) {
                    cell.inputs = [];
                }
            }
        }
    }

    let level = levels[currentLevel];

    // Step 1: Apply feedback from previous state and sequential elements
    if (gateStates.size > 0) {
        applyFeedbackStates();
    }

    // Step 2: Apply sequential element states (flip-flops)
    applySequentialStates();

    // Step 3: Propagate from sources
    level.sources.forEach(source => {
        const visited = new Set();
        propagateFlowFeedback(source.x, source.y, source.value, visited);
    });

    // Step 4: Iterative settling with feedback
    for (let iteration = 0; iteration < 10; iteration++) {
        let anyChanges = false;

        // Update gate logic
        for (let y = 0; y < gridHeight; y++) {
            for (let x = 0; x < gridWidth; x++) {
                const cell = grid[y][x];
                if (cell.type === CELL_TYPES.GATE) {
                    const oldValue = cell.value;
                    const oldPowered = cell.powered;
                    updateSingleGateLogic(cell);
                    
                    if (oldValue !== cell.value || oldPowered !== cell.powered) {
                        anyChanges = true;
                    }
                }
            }
        }

        // Propagate from all gate outputs
        for (let y = 0; y < gridHeight; y++) {
            for (let x = 0; x < gridWidth; x++) {
                const cell = grid[y][x];
                if (cell.type === CELL_TYPES.GATE && cell.powered) {
                    if (isValidPosition(x + 1, y)) {
                        const gateOutputCell = grid[y][x + 1];
                        if (gateOutputCell && gateOutputCell.type === CELL_TYPES.GATE_OUTPUT) {
                            gateOutputCell.powered = true;
                            gateOutputCell.value = cell.value;
                            
                            const visited = new Set();
                            propagateFromGateOutputFeedback(x + 1, y, cell.value, visited);
                        }
                    }
                }
            }
        }

        if (!anyChanges) break;
    }

    // Step 5: Store current state for next cycle
    gateStates.clear();
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const cell = grid[y][x];
            if (cell.type === CELL_TYPES.GATE) {
                const key = `${x},${y}`;
                gateStates.set(key, {
                    powered: cell.powered,
                    value: cell.value
                });
            }
        }
    }

    // Step 6: Update sequential elements on clock edges
    updateSequentialElements();

    // Step 7: Update displays
    updateDisplays();
}

function applySequentialStates() {
    // Apply stored sequential element outputs as sources
    sequentialElements.forEach((element, id) => {
        const state = element.getState();
        // Apply Q and Qbar outputs to the circuit
        // This would need to be connected to specific grid positions
        // Implementation depends on how flip-flops are placed in the grid
    });
}

function updateSequentialElements() {
    if (!clockSystem) return;

    // Find all potential flip-flop patterns in the circuit
    // For educational purposes, we'll detect T flip-flop patterns
    detectAndUpdateTFlipFlops();
    detectAndUpdateDFlipFlops();
}

function detectAndUpdateTFlipFlops() {
    // Look for T flip-flop patterns (simplified detection)
    // In a real implementation, this would analyze the gate connectivity
    // to identify flip-flop structures built from basic gates
    
    let level = levels[currentLevel];
    if (level && level.name === "Build 2-Bit Counter") {
        // Check for flip-flop patterns and update them
        updateCounterFlipFlops();
    }
}

function detectAndUpdateDFlipFlops() {
    // Similar to T flip-flops but for D flip-flops
    // Implementation would analyze circuit topology
}

function updateCounterFlipFlops() {
    // For the 2-bit counter, create virtual flip-flops if they don't exist
    if (!sequentialElements.has('ff0')) {
        sequentialElements.set('ff0', new TFlipFlop('FF0'));
        sequentialElements.set('ff1', new TFlipFlop('FF1'));
    }

    const ff0 = sequentialElements.get('ff0');
    const ff1 = sequentialElements.get('ff1');

    if (clockSystem && clockSystem.state) {
        // FF0 toggles on every clock edge (T=1)
        const ff0State = ff0.update(true, clockSystem.state);
        
        // FF1 toggles when FF0 goes from 1 to 0 (ripple counter)
        const ff1Clock = !ff0State.Q && ff0.previousClock; // Falling edge of FF0 Q
        const ff1State = ff1.update(true, ff1Clock);

        // Update displays with current counter state
        if (ledDisplay) {
            ledDisplay.update(ff0State.Q, ff1State.Q);
        }

        // Log the counter state
        const counterValue = (ff1State.Q ? 2 : 0) + (ff0State.Q ? 1 : 0);
        logToTerminal(`Counter: ${ff1State.Q ? 1 : 0}${ff0State.Q ? 1 : 0} (${counterValue})`);
    }
}

function updateDisplays() {
    // Update LED display if it exists
    if (ledDisplay && sequentialElements.size > 0) {
        const ff0 = sequentialElements.get('ff0');
        const ff1 = sequentialElements.get('ff1');
        
        if (ff0 && ff1) {
            const ff0State = ff0.getState();
            const ff1State = ff1.getState();
            ledDisplay.update(ff0State.Q, ff1State.Q);
        }
    }

    // Update output cells with sequential element states
    updateOutputsFromSequentialElements();
}

function updateOutputsFromSequentialElements() {
    // Connect sequential element outputs to the grid output cells
    let level = levels[currentLevel];
    if (level && level.isBuildChallenge && level.outputs) {
        const ff0 = sequentialElements.get('ff0');
        const ff1 = sequentialElements.get('ff1');
        
        if (ff0 && ff1) {
            const ff0State = ff0.getState();
            const ff1State = ff1.getState();
            
            // Find output cells and set their values
            level.outputs.forEach((output, index) => {
                if (grid[output.y] && grid[output.y][output.x]) {
                    const outputCell = grid[output.y][output.x];
                    if (index === 0) { // Bit 0
                        outputCell.powered = true;
                        outputCell.value = ff0State.Q ? 1 : 0;
                    } else if (index === 1) { // Bit 1
                        outputCell.powered = true;
                        outputCell.value = ff1State.Q ? 1 : 0;
                    }
                }
            });
        }
    }
}

function applyFeedbackStates() {
    // Apply stored states as "feedback sources"
    for (const [key, state] of gateStates) {
        const [x, y] = key.split(',').map(Number);
        if (isValidPosition(x + 1, y)) {
            const outputCell = grid[y][x + 1];
            if (outputCell && outputCell.type === CELL_TYPES.GATE_OUTPUT) {
                outputCell.powered = state.powered;
                outputCell.value = state.value;
                
                // Propagate this feedback value
                const visited = new Set();
                propagateFromGateOutputFeedback(x + 1, y, state.value, visited);
            }
        }
    }
}

function propagateFlowFeedback(x, y, value, visited) {
    const key = `${x},${y}`;
    if (visited.has(key)) return;
    visited.add(key);
    
    if (!isValidPosition(x, y)) return;
    
    const cell = grid[y][x];
    
    if (cell.type === CELL_TYPES.SOURCE || cell.type === CELL_TYPES.PIPE) {
        cell.powered = true;
        cell.value = value;
    }
    
    const neighbors = [
        {x: x, y: y-1}, {x: x, y: y+1}, 
        {x: x-1, y: y}, {x: x+1, y: y}
    ];
    
    neighbors.forEach(n => {
        if (isValidPosition(n.x, n.y)) {
            const neighborCell = grid[n.y][n.x];
            
            if (canFlowBetween(x, y, n.x, n.y)) {
                if (neighborCell.type === CELL_TYPES.PIPE) {
                    propagateFlowFeedback(n.x, n.y, value, visited);
                }
                else if (neighborCell.type === CELL_TYPES.GATE_INPUT) {
                    neighborCell.powered = true;
                    neighborCell.value = value;
                    
                    const gateCell = grid[neighborCell.gateY][neighborCell.gateX];
                    if (!gateCell.inputs) gateCell.inputs = [];
                    gateCell.inputs[neighborCell.inputIndex] = value;
                }
            }
        }
    });
}

function propagateFromGateOutputFeedback(x, y, value, visited) {
    const key = `${x},${y}`;
    if (visited.has(key)) return;
    visited.add(key);
    
    if (!isValidPosition(x, y)) return;
    
    const currentCell = grid[y][x];
    currentCell.powered = true;
    currentCell.value = value;
    
    const neighbors = [
        {x: x, y: y-1}, {x: x, y: y+1}, 
        {x: x-1, y: y}, {x: x+1, y: y}
    ];
    
    neighbors.forEach(n => {
        if (isValidPosition(n.x, n.y)) {
            const neighborCell = grid[n.y][n.x];
            
            if (canFlowFromGateOutput(x, y, n.x, n.y)) {
                if (neighborCell.type === CELL_TYPES.PIPE) {
                    neighborCell.powered = true;
                    neighborCell.value = value;
                    propagateFromGateOutputFeedback(n.x, n.y, value, visited);
                }
                else if (neighborCell.type === CELL_TYPES.OUTPUT) {
                    neighborCell.powered = true;
                    neighborCell.value = value;
                }
                else if (neighborCell.type === CELL_TYPES.GATE_INPUT) {
                    neighborCell.powered = true;
                    neighborCell.value = value;
                    
                    const gateCell = grid[neighborCell.gateY][neighborCell.gateX];
                    if (!gateCell.inputs) gateCell.inputs = [];
                    gateCell.inputs[neighborCell.inputIndex] = value;
                }
            }
        }
    });
}

function propagateFlow(x, y, value, visited) {
    const key = `${x},${y}`;
    if (visited.has(key)) return;
    visited.add(key);
    
    if (!isValidPosition(x, y)) return;
    
    const cell = grid[y][x];
    
    if (cell.type === CELL_TYPES.SOURCE || cell.type === CELL_TYPES.PIPE) {
        cell.powered = true;
        cell.value = value;
    }
    
    const neighbors = [
        {x: x, y: y-1},
        {x: x, y: y+1}, 
        {x: x-1, y: y},
        {x: x+1, y: y}
    ];
    
    neighbors.forEach(n => {
        if (isValidPosition(n.x, n.y)) {
            const neighborCell = grid[n.y][n.x];
            
            if (canFlowBetween(x, y, n.x, n.y)) {
                if (neighborCell.type === CELL_TYPES.PIPE) {
                    propagateFlow(n.x, n.y, value, visited);
                }
                else if (neighborCell.type === CELL_TYPES.GATE_INPUT) {
                    neighborCell.powered = true;
                    neighborCell.value = value;
                    
                    const gateCell = grid[neighborCell.gateY][neighborCell.gateX];
                    if (!gateCell.inputs) gateCell.inputs = [];
                    gateCell.inputs[neighborCell.inputIndex] = value;
                }
            }
        }
    });
}

function propagateFromGateOutput(x, y, value, visited) {
    const key = `${x},${y}`;
    if (visited.has(key)) return;
    visited.add(key);
    
    if (!isValidPosition(x, y)) return;
    
    const currentCell = grid[y][x];
    currentCell.powered = true;
    currentCell.value = value;
    
    const neighbors = [
        {x: x, y: y-1},
        {x: x, y: y+1}, 
        {x: x-1, y: y},
        {x: x+1, y: y}
    ];
    
    neighbors.forEach(n => {
        if (isValidPosition(n.x, n.y)) {
            const neighborCell = grid[n.y][n.x];
            
            if (canFlowFromGateOutput(x, y, n.x, n.y)) {
                if (neighborCell.type === CELL_TYPES.PIPE) {
                    neighborCell.powered = true;
                    neighborCell.value = value;
                    propagateFromGateOutput(n.x, n.y, value, visited);
                }
                else if (neighborCell.type === CELL_TYPES.OUTPUT) {
                    neighborCell.powered = true;
                    neighborCell.value = value;
                }
                else if (neighborCell.type === CELL_TYPES.GATE_INPUT) {
                    neighborCell.powered = true;
                    neighborCell.value = value;
                    
                    const gateCell = grid[neighborCell.gateY][neighborCell.gateX];
                    if (!gateCell.inputs) gateCell.inputs = [];
                    gateCell.inputs[neighborCell.inputIndex] = value;
                }
            }
        }
    });
}

function canFlowFromGateOutput(fromX, fromY, toX, toY) {
    const fromCell = grid[fromY][fromX];
    const toCell = grid[toY][toX];
    
    if (Math.abs(fromX - toX) + Math.abs(fromY - toY) !== 1) return false;
    
    if (fromCell.type === CELL_TYPES.GATE_OUTPUT) {
        return toCell.type === CELL_TYPES.PIPE || 
               toCell.type === CELL_TYPES.OUTPUT ||
               toCell.type === CELL_TYPES.GATE_INPUT; // Allow direct gate-to-gate connection
    }
    
    if (fromCell.type === CELL_TYPES.PIPE) {
        const dx = toX - fromX;
        const dy = toY - fromY;
        
        let direction = '';
        if (dx === 0 && dy === -1) direction = 'up';
        else if (dx === 0 && dy === 1) direction = 'down';
        else if (dx === -1 && dy === 0) direction = 'left';
        else if (dx === 1 && dy === 0) direction = 'right';
        
        if (direction && fromCell.connections.has(direction)) {
            return toCell.type === CELL_TYPES.PIPE || 
                   toCell.type === CELL_TYPES.OUTPUT ||
                   toCell.type === CELL_TYPES.GATE_INPUT; // Allow pipe-to-gate connection
        }
    }
    
    return false;
}

function canFlowBetween(fromX, fromY, toX, toY) {
    const fromCell = grid[fromY][fromX];
    const toCell = grid[toY][toX];
    
    if (Math.abs(fromX - toX) + Math.abs(fromY - toY) !== 1) return false;
    
    if (fromCell.type === CELL_TYPES.SOURCE) {
        return toCell.type === CELL_TYPES.PIPE || toCell.type === CELL_TYPES.GATE_INPUT;
    }
    
    if (fromCell.type === CELL_TYPES.PIPE) {
        const dx = toX - fromX;
        const dy = toY - fromY;
        
        let direction = '';
        if (dx === 0 && dy === -1) direction = 'up';
        else if (dx === 0 && dy === 1) direction = 'down';
        else if (dx === -1 && dy === 0) direction = 'left';
        else if (dx === 1 && dy === 0) direction = 'right';
        
        if (direction && fromCell.connections.has(direction)) {
            return toCell.type === CELL_TYPES.PIPE || 
                   toCell.type === CELL_TYPES.GATE_INPUT ||
                   toCell.type === CELL_TYPES.OUTPUT;
        }
    }
    
    if (fromCell.type === CELL_TYPES.GATE_OUTPUT) {
        return toCell.type === CELL_TYPES.PIPE || toCell.type === CELL_TYPES.OUTPUT;
    }
    
    return false;
}

function updateAllGatesLogic() {
    for (let y = 0; y < gridHeight; y++) {
        for (let x = 0; x < gridWidth; x++) {
            const cell = grid[y][x];
            if (cell.type === CELL_TYPES.GATE) {
                updateSingleGateLogic(cell);
            }
        }
    }
}

function updateSingleGateLogic(gateCell) {
    const requiredInputs = gateCell.gateType === 'NOT' ? 1 : 2;
    const validInputs = gateCell.inputs ? gateCell.inputs.filter(v => v !== undefined) : [];
    
    if (validInputs.length === requiredInputs) {
        gateCell.powered = true;
        gateCell.value = calculateGateOutput(gateCell.gateType, gateCell.inputs);
    } else {
        gateCell.powered = false;
        gateCell.value = 0;
    }
}

function calculateGateOutput(gateType, inputs) {
    if (!inputs || inputs.length === 0) return 0;
    
    switch (gateType) {
        case 'AND':
            return (inputs[0] === 1 && inputs[1] === 1) ? 1 : 0;
        case 'OR':
            return (inputs[0] === 1 || inputs[1] === 1) ? 1 : 0;
        case 'NOT':
            return inputs[0] === 1 ? 0 : 1;
        case 'NAND':
            return (inputs[0] === 1 && inputs[1] === 1) ? 0 : 1;
        case 'NOR':
            return (inputs[0] === 1 || inputs[1] === 1) ? 0 : 1;
        case 'XOR':
            return (inputs[0] !== inputs[1]) ? 1 : 0;
        default:
            return 0;
    }
}

function setupClockEventHandlers() {
    // Clock step button
    const clockStepBtn = document.getElementById('clockStepBtn');
    if (clockStepBtn) {
        clockStepBtn.addEventListener('click', () => {
            if (clockSystem) {
                clockSystem.step();
                updateFlow();
                needsRedraw = true;
            }
        });
    }

    // Auto clock button
    const clockAutoBtn = document.getElementById('clockAutoBtn');
    if (clockAutoBtn) {
        clockAutoBtn.addEventListener('click', (e) => {
            if (clockSystem) {
                if (clockSystem.autoMode) {
                    clockSystem.stopAuto();
                    e.target.textContent = 'Auto Clock';
                    e.target.style.backgroundColor = '#00d4ff';
                } else {
                    clockSystem.startAuto();
                    e.target.textContent = 'Stop Auto';
                    e.target.style.backgroundColor = '#ff4444';
                }
            }
        });
    }

    // Clock reset button
    const clockResetBtn = document.getElementById('clockResetBtn');
    if (clockResetBtn) {
        clockResetBtn.addEventListener('click', () => {
            if (clockSystem) {
                clockSystem.reset();
                
                // Reset auto button
                const autoBtn = document.getElementById('clockAutoBtn');
                if (autoBtn) {
                    autoBtn.textContent = 'Auto Clock';
                    autoBtn.style.backgroundColor = '#00d4ff';
                }
                
                // Reset displays
                if (ledDisplay) {
                    ledDisplay.update(false, false);
                }
                
                updateFlow();
                needsRedraw = true;
            }
        });
    }

    // Clock speed control
    const speedSlider = document.getElementById('clockSpeed');
    const speedValue = document.getElementById('clockSpeedValue');
    
    if (speedSlider && speedValue) {
        speedSlider.addEventListener('input', (e) => {
            const period = parseInt(e.target.value);
            const frequency = 1000 / period;
            speedValue.textContent = period + 'ms';
            
            if (clockSystem) {
                clockSystem.setFrequency(frequency);
            }
        });

        // Initialize display
        const initialPeriod = speedSlider.value;
        speedValue.textContent = initialPeriod + 'ms';
    }
}

function checkSolution() {
    let level;
    if (currentLevel === -1 || isTutorial) {
        level = tutorialLevel;
    } else {
        level = levels[currentLevel];
    }

    // For build challenge levels with sequential logic
    if (level.isBuildChallenge) {
        // Use new level checker framework
        if (level.levelChecker) {
            return runLevelChecker(level, level.levelChecker);
        }
        
        // Legacy handling for levels without specific checkers
        if (level.name.includes("Counter")) {
            return checkCounterSolution(level);
        }
        
        if (level.name.includes("Timer")) {
            return checkTimerSolution(level);
        }
        
        // Regular build level checking
        if (level.outputs) {
            // Multiple outputs - check all outputs on the larger grid
            let allPowered = true;
            for (let y = 0; y < gridHeight; y++) {
                for (let x = 0; x < gridWidth; x++) {
                    const cell = grid[y][x];
                    if (cell.type === CELL_TYPES.OUTPUT) {
                        if (!cell.powered) {
                            allPowered = false;
                            break;
                        }
                    }
                }
                if (!allPowered) break;
            }
            
            if (allPowered) {
                showMessage("Great circuit design! All outputs working!", "success");
                document.getElementById('nextBtn').disabled = false;
                logToTerminal("Solution verified - all outputs powered!");
                return true;
            } else {
                showMessage("Connect all outputs to complete the circuit!", "error");
                return false;
            }
        } else {
            // Single output - find it on the larger grid
            let outputPowered = false;
            for (let y = 0; y < gridHeight; y++) {
                for (let x = 0; x < gridWidth; x++) {
                    const cell = grid[y][x];
                    if (cell.type === CELL_TYPES.OUTPUT && cell.powered) {
                        outputPowered = true;
                        break;
                    }
                }
                if (outputPowered) break;
            }
            
            if (outputPowered) {
                showMessage("Excellent circuit! Logic working correctly!", "success");
                document.getElementById('nextBtn').disabled = false;
                logToTerminal("Solution verified - output powered!");
                return true;
            } else {
                showMessage("Connect the circuit to the output!", "error");
                return false;
            }
        }
    }

    // Enhanced checking for multi-gate puzzle levels
    if (level.isMultiGate) {
        const outputCell = grid[level.output.y][level.output.x];
        
        if (!outputCell.powered) {
            showMessage("Connect the flow from inputs through all gates to the output!", "error");
            return false;
        }
        
        // Determine expected output value (assuming first truthTable entry)
        const expected = (typeof level.truthTable[0].output === 'number') 
                         ? level.truthTable[0].output : null;
        
        if (expected !== null && outputCell.value !== expected) {
            showMessage(`Output should be ${expected}. Make sure to use all gates properly.`, "error");
            return false;
        }
        
        // Ensure all gates in this level have been powered (used)
        const allGatesPowered = level.gates.every(gate => grid[gate.y][gate.x].powered);
        if (!allGatesPowered) {
            showMessage("Use all the logic gates to solve the puzzle!", "error");
            return false;
        }
        
        // All conditions met – puzzle solved
        score += 150;
        updateScore();
        showMessage("Puzzle solved! Excellent logic!", "success");
        document.getElementById('nextBtn').disabled = false;
        return true;
    }

    // Regular single gate level checking
    const outputCell = grid[level.output.y][level.output.x];
    
    if (!outputCell.powered) {
        showMessage("Connect the flow from inputs through the gate to the output!", "error");
        return false;
    }
    
    // Check if gates have correct inputs (for single gate levels)
    if (level.gate) {
        const gateCell = grid[level.gate.y][level.gate.x];
        const requiredInputs = gateCell.gateType === 'NOT' ? 1 : 2;
        const validInputs = gateCell.inputs ? gateCell.inputs.filter(v => v !== undefined) : [];
        
        if (validInputs.length !== requiredInputs) {
            showMessage(`Connect all ${requiredInputs} input(s) to the ${gateCell.gateType} gate!`, "error");
            return false;
        }
        
        const inputValues = level.sources.map(s => s.value);
        const expectedOutput = calculateGateOutput(gateCell.gateType, inputValues);
        
        if (outputCell.value === expectedOutput) {
            if (!isTutorial) {
                score += 100;
                updateScore();
            }
            showMessage("Correct! Well done!", "success");
            document.getElementById('nextBtn').disabled = false;
            
            if (isTutorial) {
                tutorialStep = tutorialSteps.length;
                hideTutorial();
            }
            
            return true;
        } else {
            showMessage(`Output should be ${expectedOutput} based on the ${gateCell.gateType} gate logic!`, "error");
            return false;
        }
    }
    
    return false;
}

function checkCounterSolution(level) {
    // For counter levels, we need to verify the circuit can count
    if (!clockSystem || !sequentialElements.has('ff0') || !sequentialElements.has('ff1')) {
        showMessage("Build a working 2-bit counter first! Use clock stepping to test.", "error");
        return false;
    }

    const ff0 = sequentialElements.get('ff0');
    const ff1 = sequentialElements.get('ff1');

    // Check if we have valid flip-flop states
    if (!ff0 || !ff1) {
        showMessage("Counter flip-flops not properly configured!", "error");
        return false;
    }

    // For simplicity, we'll accept the solution if flip-flops exist and outputs are connected
    const outputsConnected = level.outputs.every(output => {
        const cell = grid[output.y][output.x];
        return cell && cell.type === CELL_TYPES.OUTPUT;
    });

    if (outputsConnected && clockSystem.cycleCount > 0) {
        showMessage("Excellent! Your 2-bit counter is working! Use the clock controls to see it count.", "success");
        document.getElementById('nextBtn').disabled = false;
        logToTerminal("2-bit counter solution verified!");
        return true;
    } else {
        showMessage("Connect the flip-flop outputs and test with clock steps!", "error");
        return false;
    }
}

function checkTimerSolution(level) {
    // Timer solutions need more complex verification
    showMessage("Timer circuit detected. Use clock stepping to verify it produces exactly 3 pulses then stops.", "");
    document.getElementById('nextBtn').disabled = false;
    return true;
}

// Level Checker Framework with Double-Buffered Simulation
function runLevelChecker(level, checkerType) {
    switch (checkerType) {
        case 'counter2bit':
            return checkCounter2Bit(level);
        case 'timer3pulse':
            return checkTimer3Pulse(level);
        case 'delay2cycle':
            return checkDelay2Cycle(level);
        case 'fulladder':
            return checkFullAdder(level);
        default:
            showMessage(`Unknown checker type: ${checkerType}`, "error");
            return false;
    }
}

// Level 10 - 2-Bit Counter Checker
function checkCounter2Bit(level) {
    // Reset simulation engine
    simEngine.reset();
    
    // Simulate the circuit for 8 clock ticks
    const expectedSequence = [0, 1, 2, 3, 0, 1, 2, 3]; // 2-bit counter sequence
    const actualSequence = [];
    
    // Initialize outputs to 0
    let q0 = 0, q1 = 0;
    
    for (let tick = 0; tick < 8; tick++) {
        // Set up current state
        level.outputs.forEach((output, index) => {
            const outputCell = grid[output.y][output.x];
            if (outputCell && outputCell.type === CELL_TYPES.OUTPUT && outputCell.powered) {
                if (index === 0) q0 = outputCell.value; // Q0
                if (index === 1) q1 = outputCell.value; // Q1
            }
        });
        
        const currentValue = (q1 << 1) | q0; // Convert to decimal
        actualSequence.push(currentValue);
        
        // Step simulation for next cycle
        if (clockSystem) {
            clockSystem.step();
            updateFlow(); // Process the clock edge
        }
    }
    
    // Check if sequence matches expected pattern
    let isValid = true;
    for (let i = 0; i < Math.min(expectedSequence.length, actualSequence.length); i++) {
        if (actualSequence[i] !== expectedSequence[i]) {
            isValid = false;
            break;
        }
    }
    
    if (isValid) {
        showMessage("Perfect! Your 2-bit counter cycles through 00→01→10→11→00!", "success");
        document.getElementById('nextBtn').disabled = false;
        return true;
    } else {
        showMessage(`Counter sequence incorrect. Expected: ${expectedSequence.slice(0, 4)}, Got: ${actualSequence.slice(0, 4)}`, "error");
        return false;
    }
}

// Level 11 - 3-Pulse Timer Checker  
function checkTimer3Pulse(level) {
    simEngine.reset();
    
    const expectedOutput = [1, 1, 1, 0, 0, 0, 0, 0]; // Exactly 3 pulses then stop
    const actualOutput = [];
    
    for (let tick = 0; tick < 8; tick++) {
        // Read output value
        let outputValue = 0;
        level.outputs.forEach(output => {
            const outputCell = grid[output.y][output.x];
            if (outputCell && outputCell.type === CELL_TYPES.OUTPUT && outputCell.powered) {
                outputValue = outputCell.value;
            }
        });
        
        actualOutput.push(outputValue);
        
        // Step simulation
        if (clockSystem) {
            clockSystem.step();
            updateFlow();
        }
    }
    
    // Verify exact 3-pulse pattern
    const isValid = actualOutput.length >= 6 && 
                   actualOutput.slice(0, 3).every(v => v === 1) &&
                   actualOutput.slice(3, 6).every(v => v === 0);
    
    if (isValid) {
        showMessage("Excellent! Your timer produces exactly 3 pulses then stops forever!", "success");
        document.getElementById('nextBtn').disabled = false;
        return true;
    } else {
        showMessage(`Timer pattern incorrect. Expected: 1,1,1,0,0,0... Got: ${actualOutput.slice(0, 6)}`, "error");
        return false;
    }
}

// Level 12 - 2-Cycle Delay Checker
function checkDelay2Cycle(level) {
    simEngine.reset();
    
    // Generate random input sequence of length 12
    const inputSequence = Array.from({length: 12}, () => Math.random() < 0.5 ? 1 : 0);
    const outputSequence = [];
    
    // Input source should be controllable for testing
    const inputSource = level.sources.find(s => s.label === "Input");
    
    for (let tick = 0; tick < 12; tick++) {
        // Set input value for this tick
        if (inputSource) {
            const inputCell = grid[inputSource.y][inputSource.x];
            if (inputCell) {
                inputCell.value = inputSequence[tick];
                inputCell.powered = true;
            }
        }
        
        // Read output
        let outputValue = 0;
        level.outputs.forEach(output => {
            const outputCell = grid[output.y][output.x];
            if (outputCell && outputCell.type === CELL_TYPES.OUTPUT && outputCell.powered) {
                outputValue = outputCell.value;
            }
        });
        outputSequence.push(outputValue);
        
        // Step simulation
        if (clockSystem) {
            clockSystem.step();
            updateFlow();
        }
    }
    
    // Verify 2-cycle delay: OUT[t] should equal IN[t-2]
    let isValid = true;
    for (let i = 2; i < inputSequence.length; i++) {
        if (outputSequence[i] !== inputSequence[i - 2]) {
            isValid = false;
            break;
        }
    }
    
    // First two outputs should be 0 (reset state)
    const resetCorrect = outputSequence.slice(0, 2).every(v => v === 0);
    
    if (isValid && resetCorrect) {
        showMessage("Perfect! Your delay circuit outputs the input delayed by exactly 2 cycles!", "success");
        document.getElementById('nextBtn').disabled = false;
        return true;
    } else {
        showMessage("Delay circuit not working correctly. Check your D-latch chain.", "error");
        return false;
    }
}

// Level 13 - Full Adder Checker
function checkFullAdder(level) {
    const truthTable = [
        {A: 0, B: 0, Cin: 0, Sum: 0, Cout: 0},
        {A: 0, B: 0, Cin: 1, Sum: 1, Cout: 0},
        {A: 0, B: 1, Cin: 0, Sum: 1, Cout: 0},
        {A: 0, B: 1, Cin: 1, Sum: 0, Cout: 1},
        {A: 1, B: 0, Cin: 0, Sum: 1, Cout: 0},
        {A: 1, B: 0, Cin: 1, Sum: 0, Cout: 1},
        {A: 1, B: 1, Cin: 0, Sum: 0, Cout: 1},
        {A: 1, B: 1, Cin: 1, Sum: 1, Cout: 1}
    ];
    
    let allTestsPassed = true;
    let failedCase = null;
    
    for (const testCase of truthTable) {
        // Set input values
        level.sources.forEach(source => {
            const sourceCell = grid[source.y][source.x];
            if (sourceCell) {
                switch (source.label) {
                    case "A":
                        sourceCell.value = testCase.A;
                        break;
                    case "B":
                        sourceCell.value = testCase.B;
                        break;
                    case "Cin":
                        sourceCell.value = testCase.Cin;
                        break;
                }
                sourceCell.powered = true;
            }
        });
        
        // Update circuit simulation
        updateFlow();
        
        // Read outputs
        let actualSum = 0, actualCout = 0;
        level.outputs.forEach(output => {
            const outputCell = grid[output.y][output.x];
            if (outputCell && outputCell.type === CELL_TYPES.OUTPUT && outputCell.powered) {
                if (output.label === "Sum") {
                    actualSum = outputCell.value;
                } else if (output.label === "Cout") {
                    actualCout = outputCell.value;
                }
            }
        });
        
        // Verify results
        if (actualSum !== testCase.Sum || actualCout !== testCase.Cout) {
            allTestsPassed = false;
            failedCase = {
                inputs: `A=${testCase.A}, B=${testCase.B}, Cin=${testCase.Cin}`,
                expected: `Sum=${testCase.Sum}, Cout=${testCase.Cout}`,
                actual: `Sum=${actualSum}, Cout=${actualCout}`
            };
            break;
        }
    }
    
    if (allTestsPassed) {
        showMessage("Perfect! Your full adder passes all 8 test cases!", "success");
        document.getElementById('nextBtn').disabled = false;
        return true;
    } else {
        showMessage(`Full adder failed test case: ${failedCase.inputs}. Expected ${failedCase.expected}, got ${failedCase.actual}`, "error");
        return false;
    }
}

function showMessage(text, type) {
    const messageEl = document.getElementById('message');
    messageEl.textContent = text;
    messageEl.className = type || '';
    
    if (text) {
        setTimeout(() => {
            messageEl.textContent = '';
            messageEl.className = '';
        }, 4000);
    }
}

function updateScore() {
    document.getElementById('score').textContent = score;
}

function updateLevelInfo() {
    let level;
    if (currentLevel === -1 || isTutorial) {
        level = tutorialLevel;
    } else {
        level = levels[currentLevel];
    }
    
    // Calculate optimal grid size based on available screen space
    const availableWidth = window.innerWidth - 400; // Leave space for sidebar and padding
    const availableHeight = window.innerHeight * 0.6; // Use 60% of screen height
    
    // Apply layout classes based on level type
    const gameArea = document.getElementById('gameArea');
    const controls = document.getElementById('controls');
    const levelSelect = document.getElementById('levelSelect');
    const message = document.getElementById('message');
    const sidePanel = document.getElementById('sidePanel');
    const levelGrid = document.getElementById('levelGrid');
    const canvasContainer = document.getElementById('canvasContainer');
    
    if (level.isBuildChallenge) {
        gameArea.classList.add('build-level');
        controls.classList.add('build-level');
        levelSelect.classList.add('build-level');
        message.classList.add('build-level');
        sidePanel.classList.add('build-level');
        levelGrid.classList.add('build-level');
        canvasContainer.classList.add('build-level');
        
        // For build levels, use as much space as possible while maintaining reasonable cell size
        const maxCellSize = 40;
        const minCellSize = 20;
        
        // Calculate cell size that fits the desired grid
        let cellSizeWidth = Math.floor(availableWidth / 30);
        let cellSizeHeight = Math.floor(availableHeight / 20);
        let optimalCellSize = Math.min(cellSizeWidth, cellSizeHeight);
        
        // Clamp cell size to reasonable bounds
        optimalCellSize = Math.max(minCellSize, Math.min(maxCellSize, optimalCellSize));
        
        gridWidth = level.gridWidth || 30;
        gridHeight = level.gridHeight || 20;
        
        canvas.width = gridWidth * optimalCellSize;
        canvas.height = gridHeight * optimalCellSize;
        
        // Update global cell size for this level
        window.currentCellSize = optimalCellSize;
    } else {
        gameArea.classList.remove('build-level');
        controls.classList.remove('build-level');
        levelSelect.classList.remove('build-level');
        message.classList.remove('build-level');
        sidePanel.classList.remove('build-level');
        levelGrid.classList.remove('build-level');
        canvasContainer.classList.remove('build-level');
        
        // For regular levels, use standard sizing
        gridWidth = level.gridWidth || 15;
        gridHeight = level.gridHeight || 10;
        
        canvas.width = gridWidth * cellSize;
        canvas.height = gridHeight * cellSize;
        
        window.currentCellSize = cellSize;
    }
    
    if (isTutorial) {
        document.getElementById('levelNumber').textContent = 'Tutorial';
    } else {
        document.getElementById('levelNumber').textContent = currentLevel + 1;
    }
    
    document.getElementById('gateType').textContent = level.name;
    
    const truthTableEl = document.getElementById('truthTable');
    truthTableEl.innerHTML = `
        <table>
            <tr>
                <th>Inputs</th>
                <th>Output</th>
            </tr>
            ${level.truthTable.map(row => `
                <tr>
                    <td>
                        ${Array.isArray(row.inputs) 
                            ? row.inputs.map(i => `<span class="flow-indicator ${i ? 'flow-on' : 'flow-off'}"></span>`).join(' ')
                            : row.inputs
                        }
                    </td>
                    <td>
                        ${typeof row.output === 'number' 
                            ? `<span class="flow-indicator ${row.output ? 'flow-on' : 'flow-off'}"></span>`
                            : row.output
                        }
                    </td>
                </tr>
            `).join('')}
        </table>
    `;
    
    const descriptionEl = document.getElementById('gateDescription');
    descriptionEl.innerHTML = `
        <h3>How it works:</h3>
        <p>${level.description}</p>
    `;
    
    if (level.isBuildChallenge) {
        document.getElementById('gateSelector').style.display = 'block';
        const gateOptionsDiv = document.getElementById('gateOptions');
        gateOptionsDiv.innerHTML = '';
        
        // Apply compact styling
        const gateSelector = document.getElementById('gateSelector');
        const gateDescription = document.getElementById('gateDescription');
        const buildInfo = document.getElementById('buildInfo');
        
        gateSelector.classList.add('build-level');
        gateDescription.classList.add('build-level');
        buildInfo.classList.add('build-level');
        
        level.availableGates.forEach(gateType => {
            const btn = document.createElement('button');
            btn.className = 'gate-option';
            btn.textContent = gateType;
            btn.onclick = () => {
                if (selectedGateType === gateType) {
                    selectedGateType = null;
                    previewGate = null;
                    document.querySelectorAll('.gate-option').forEach(b => b.classList.remove('selected'));
                } else {
                    selectedGateType = gateType;
                    document.querySelectorAll('.gate-option').forEach(b => b.classList.remove('selected'));
                    btn.classList.add('selected');
                }
                needsRedraw = true;
            };
            gateOptionsDiv.appendChild(btn);
        });
        
        // Add delete mode button
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'gate-option';
        deleteBtn.textContent = '🗑️ Delete';
        deleteBtn.style.backgroundColor = '#ff4444';
        deleteBtn.onclick = () => {
            if (selectedGateType === 'DELETE') {
                selectedGateType = null;
                previewGate = null;
                document.querySelectorAll('.gate-option').forEach(b => b.classList.remove('selected'));
            } else {
                selectedGateType = 'DELETE';
                previewGate = null;
                document.querySelectorAll('.gate-option').forEach(b => b.classList.remove('selected'));
                deleteBtn.classList.add('selected');
            }
            needsRedraw = true;
        };
        gateOptionsDiv.appendChild(deleteBtn);
        
        maxGatesAllowed = level.maxGates;
        updateBuildInfo();

        // Show clock controls for sequential circuits
        if (level.supportsClock || level.name.includes("Counter") || level.name.includes("Timer") || level.name.includes("Delay")) {
            document.getElementById('clockControls').style.display = 'block';
            document.getElementById('ledDisplay').style.display = 'block';
            document.getElementById('terminalOutput').style.display = 'block';
            
            // Initialize systems
            if (!clockSystem) {
                clockSystem = new ClockGenerator();
                setupClockEventHandlers();
            }
            
            if (!ledDisplay) {
                ledDisplay = new LEDDisplaySystem('ledCanvas');
            }
            
            if (!terminal) {
                terminal = new TerminalSystem('terminal');
            }
            
            // Reset systems
            clockSystem.reset();
            terminal.clear();
            ledDisplay.update(false, false);
            
        } else {
            document.getElementById('clockControls').style.display = 'none';
            document.getElementById('ledDisplay').style.display = 'none';
            document.getElementById('terminalOutput').style.display = 'none';
        }
    } else {
        document.getElementById('gateSelector').style.display = 'none';
        document.getElementById('clockControls').style.display = 'none';
        document.getElementById('ledDisplay').style.display = 'none';
        document.getElementById('terminalOutput').style.display = 'none';
        selectedGateType = null;
        
        // Remove compact styling
        const gateSelector = document.getElementById('gateSelector');
        const gateDescription = document.getElementById('gateDescription');
        const buildInfo = document.getElementById('buildInfo');
        
        gateSelector.classList.remove('build-level');
        gateDescription.classList.remove('build-level');
        buildInfo.classList.remove('build-level');
    }
    
    // Show level-specific UI components
    showLevelSpecificUI(level);
    
    document.getElementById('nextBtn').disabled = true;
}

function nextLevel() {
    if (isTutorial) {
        isTutorial = false;
        currentLevel = 0;
        completedLevels.add(-1);
        unlockedLevels = Math.max(unlockedLevels, 2);
    } else if (currentLevel < levels.length - 1) {
        completedLevels.add(currentLevel);
        currentLevel++;
        unlockedLevels = Math.max(unlockedLevels, currentLevel + 2);
    } else {
        showMessage(`Game Complete! Final Score: ${score}`, 'success');
        document.getElementById('nextBtn').disabled = true;
        completedLevels.add(currentLevel);
        updateLevelSelect();
        return;
    }
    
    updateLevelInfo(); // This must come first to set grid dimensions
    initGrid();
    updateLevelSelect();
    updateFlow();
    needsRedraw = true;
    showMessage('');
}

function selectLevel(levelIndex) {
    // Check if level is unlocked
    if (levelIndex > unlockedLevels) {
        showMessage("Complete previous levels to unlock this one!", "error");
        return;
    }
    
    if (levelIndex === -1) {
        isTutorial = true;
        currentLevel = -1;
        tutorialStep = 0;
        showTutorial();
    } else {
        isTutorial = false;
        currentLevel = levelIndex;
    }
    
    updateLevelInfo(); // This must come first to set grid dimensions
    initGrid();
    updateLevelSelect();
    updateFlow();
    needsRedraw = true;
    showMessage('');
}

function updateLevelSelect() {
    const levelGrid = document.getElementById('levelGrid');
    if (!levelGrid) return;
    
    levelGrid.innerHTML = '';
    
    // Check if we're in a build level
    let level = currentLevel === -1 || isTutorial ? tutorialLevel : levels[currentLevel];
    const isBuildLevel = level && level.isBuildChallenge;
    
    const tutorialBtn = document.createElement('button');
    tutorialBtn.className = 'level-button';
    if (isBuildLevel) tutorialBtn.classList.add('build-level');
    tutorialBtn.textContent = 'T';
    tutorialBtn.title = 'Tutorial';
    
    if (completedLevels.has(-1)) {
        tutorialBtn.classList.add('completed');
        const stars = document.createElement('div');
        stars.className = 'stars';
        stars.innerHTML = '<div class="star"></div><div class="star"></div><div class="star"></div>';
        tutorialBtn.appendChild(stars);
    }
    
    if (currentLevel === -1 && isTutorial) {
        tutorialBtn.classList.add('current');
    }
    
    tutorialBtn.addEventListener('click', () => selectLevel(-1));
    levelGrid.appendChild(tutorialBtn);
    
    for (let i = 0; i < levels.length; i++) {
        const btn = document.createElement('button');
        btn.className = 'level-button';
        if (isBuildLevel) btn.classList.add('build-level');
        btn.textContent = (i + 1).toString();
        btn.title = levels[i].name;
        
        // Mark challenge levels (10-13, which are indices 9-12)
        const isChallengeLevel = i >= 9 && i <= 12;
        if (isChallengeLevel) {
            btn.classList.add('challenge');
            btn.title = `Challenge: ${levels[i].name}`;
            
            // Add challenge badge
            const badge = document.createElement('div');
            badge.className = 'challenge-badge beta-badge';
            badge.textContent = 'β';
            btn.appendChild(badge);
            
            // Add tooltip
            const tooltip = document.createElement('div');
            tooltip.className = 'challenge-tooltip';
            tooltip.textContent = 'Advanced Challenge Level';
            btn.appendChild(tooltip);
        }
        
        if (completedLevels.has(i)) {
            btn.classList.add('completed');
            const stars = document.createElement('div');
            stars.className = 'stars';
            stars.innerHTML = '<div class="star"></div><div class="star"></div><div class="star"></div>';
            btn.appendChild(stars);
        }
        
        if (i > unlockedLevels) {
            btn.classList.add('locked');
            btn.disabled = true;
        }
        
        if (currentLevel === i && !isTutorial) {
            btn.classList.add('current');
        }
        
        btn.addEventListener('click', () => selectLevel(i));
        levelGrid.appendChild(btn);
    }
}

function resetLevel() {
    updateLevelInfo(); // This must come first to set grid dimensions
    initGrid();
    updateFlow();
    needsRedraw = true;
    showMessage('');
    document.getElementById('nextBtn').disabled = true;
}

function showTutorial() {
    const overlay = document.getElementById('tutorialOverlay');
    overlay.style.display = 'flex';
    updateTutorialStep();
}

function hideTutorial() {
    const overlay = document.getElementById('tutorialOverlay');
    overlay.style.display = 'none';
}

function updateTutorialStep() {
    if (tutorialStep >= tutorialSteps.length) {
        hideTutorial();
        return;
    }
    
    const step = tutorialSteps[tutorialStep];
    document.getElementById('tutorialTitle').textContent = step.title;
    document.getElementById('tutorialText').textContent = step.text;
    
    if (tutorialStep === tutorialSteps.length - 1) {
        document.getElementById('tutorialSkip').style.display = 'none';
        document.getElementById('tutorialNext').textContent = 'Start Playing';
    }
}

canvas.addEventListener('mousedown', (e) => {
    if (isTutorial && tutorialStep < 4) return;
    
    const coords = getGridCoordinates(e);
    
    if (e.button === 0) {
        let level = currentLevel === -1 || isTutorial ? tutorialLevel : levels[currentLevel];
        
        if (level.isBuildChallenge && selectedGateType) {
            if (selectedGateType === 'DELETE') {
                // Delete mode - remove gate or pipe
                if (removeGateFromBuild(coords.x, coords.y)) {
                    return;
                } else {
                    removePipe(coords.x, coords.y);
                    return;
                }
            } else {
                // Gate placement mode
                if (placeGateFromSelector(coords.x, coords.y)) {
                    return;
                } else {
                    showMessage("Cannot place gate here – space is occupied or out of bounds.", "error");
                    return;
                }
            }
        }
        
        dragging = true;
        lastCell = coords;
        placePipe(coords.x, coords.y);
    }
});

canvas.addEventListener('mousemove', (e) => {
    const coords = getGridCoordinates(e);
    let level = currentLevel === -1 || isTutorial ? tutorialLevel : levels[currentLevel];
    
    // Update preview for gate placement
    if (level.isBuildChallenge && selectedGateType && selectedGateType !== 'DELETE') {
        previewGate = coords;
        needsRedraw = true;
    } else {
        if (previewGate) {
            previewGate = null;
            needsRedraw = true;
        }
    }
    
    if (!dragging) return;
    
    if (!lastCell || coords.x !== lastCell.x || coords.y !== lastCell.y) {
        if (lastCell) {
            drawLine(lastCell.x, lastCell.y, coords.x, coords.y);
        }
        lastCell = coords;
    }
});

canvas.addEventListener('mouseup', () => {
    dragging = false;
    lastCell = null;
});

canvas.addEventListener('mouseleave', () => {
    dragging = false;
    lastCell = null;
    previewGate = null;
    needsRedraw = true;
});

canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const coords = getGridCoordinates(e);
    
    let level = currentLevel === -1 || isTutorial ? tutorialLevel : levels[currentLevel];
    
    if (level.isBuildChallenge && removeGateFromBuild(coords.x, coords.y)) {
        return;
    }
    
    removePipe(coords.x, coords.y);
});

function drawLine(x0, y0, x1, y1) {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    
    while (true) {
        placePipe(x0, y0);
        
        if (x0 === x1 && y0 === y1) break;
        
        const e2 = 2 * err;
        if (e2 > -dy) {
            err -= dy;
            x0 += sx;
        }
        if (e2 < dx) {
            err += dx;
            y0 += sy;
        }
    }
}

document.getElementById('resetBtn').addEventListener('click', resetLevel);
document.getElementById('checkBtn').addEventListener('click', checkSolution);
document.getElementById('nextBtn').addEventListener('click', nextLevel);

document.getElementById('tutorialNext').addEventListener('click', () => {
    tutorialStep++;
    if (tutorialStep >= tutorialSteps.length) {
        hideTutorial();
    } else {
        updateTutorialStep();
    }
});

document.getElementById('tutorialSkip').addEventListener('click', () => {
    tutorialStep = tutorialSteps.length;
    hideTutorial();
});

function render() {
    if (needsRedraw) {
        drawGrid();
        needsRedraw = false;
    }
    
    flowAnimationPhase++;
    if (flowAnimationPhase % 30 === 0) {
        needsRedraw = true;
    }
    
    requestAnimationFrame(render);
}

document.addEventListener('DOMContentLoaded', function() {
    initGrid();
    updateLevelInfo();
    updateScore();
    updateFlow();
    needsRedraw = true;
    
    setTimeout(() => {
        updateLevelSelect();
    }, 100);
    
    render();
    
    if (isTutorial) {
        setTimeout(() => {
            showTutorial();
        }, 200);
    }

    // Initialize clock system event handlers
    setupClockEventHandlers();
    
    // Initialize new UI components
    setupNewUIComponents();
    
    // Log initial message
    logToTerminal("Logic gate simulator initialized");
});

// Enhanced UI Functions for New Levels
function setupNewUIComponents() {
    // Truth table tester for full adder
    const testAllCasesBtn = document.getElementById('testAllCases');
    const testSingleCaseBtn = document.getElementById('testSingleCase');
    
    if (testAllCasesBtn) {
        testAllCasesBtn.addEventListener('click', testFullAdderTruthTable);
    }
    
    if (testSingleCaseBtn) {
        testSingleCaseBtn.addEventListener('click', testSingleFullAdderCase);
    }
}

function updateBinaryDisplay(q1, q0) {
    const binaryEl = document.getElementById('binaryValue');
    const decimalEl = document.getElementById('decimalValue');
    
    if (binaryEl && decimalEl) {
        const binaryStr = `${q1}${q0}`;
        const decimalVal = (q1 << 1) | q0;
        
        binaryEl.textContent = binaryStr;
        decimalEl.textContent = decimalVal.toString();
    }
}

function updateTraceDisplay(inputValue, outputValue) {
    const inputTraceEl = document.getElementById('inputTrace');
    const outputTraceEl = document.getElementById('outputTrace');
    
    if (inputTraceEl && outputTraceEl) {
        // Keep last 8 samples
        let inputTrace = inputTraceEl.textContent.slice(1) + (inputValue ? '1' : '0');
        let outputTrace = outputTraceEl.textContent.slice(1) + (outputValue ? '1' : '0');
        
        // Ensure exactly 8 characters
        if (inputTrace.length > 8) inputTrace = inputTrace.slice(-8);
        if (outputTrace.length > 8) outputTrace = outputTrace.slice(-8);
        if (inputTrace.length < 8) inputTrace = '-'.repeat(8 - inputTrace.length) + inputTrace;
        if (outputTrace.length < 8) outputTrace = '-'.repeat(8 - outputTrace.length) + outputTrace;
        
        inputTraceEl.textContent = inputTrace;
        outputTraceEl.textContent = outputTrace;
    }
}

function testFullAdderTruthTable() {
    const level = levels[currentLevel];
    if (!level || level.levelChecker !== 'fulladder') {
        showTestResult('This tester is only available for the full adder level.', false);
        return;
    }
    
    const truthTable = [
        {A: 0, B: 0, Cin: 0, Sum: 0, Cout: 0},
        {A: 0, B: 0, Cin: 1, Sum: 1, Cout: 0},
        {A: 0, B: 1, Cin: 0, Sum: 1, Cout: 0},
        {A: 0, B: 1, Cin: 1, Sum: 0, Cout: 1},
        {A: 1, B: 0, Cin: 0, Sum: 1, Cout: 0},
        {A: 1, B: 0, Cin: 1, Sum: 0, Cout: 1},
        {A: 1, B: 1, Cin: 0, Sum: 0, Cout: 1},
        {A: 1, B: 1, Cin: 1, Sum: 1, Cout: 1}
    ];
    
    let results = [];
    let passedTests = 0;
    
    for (const testCase of truthTable) {
        // Set input values
        level.sources.forEach(source => {
            const sourceCell = grid[source.y][source.x];
            if (sourceCell) {
                switch (source.label) {
                    case "A": sourceCell.value = testCase.A; break;
                    case "B": sourceCell.value = testCase.B; break;
                    case "Cin": sourceCell.value = testCase.Cin; break;
                }
                sourceCell.powered = true;
            }
        });
        
        // Update circuit
        updateFlow();
        
        // Read outputs
        let actualSum = 0, actualCout = 0;
        level.outputs.forEach(output => {
            const outputCell = grid[output.y][output.x];
            if (outputCell && outputCell.type === CELL_TYPES.OUTPUT && outputCell.powered) {
                if (output.label === "Sum") actualSum = outputCell.value;
                else if (output.label === "Cout") actualCout = outputCell.value;
            }
        });
        
        const passed = (actualSum === testCase.Sum && actualCout === testCase.Cout);
        if (passed) passedTests++;
        
        const status = passed ? '✓' : '✗';
        results.push(`${status} A=${testCase.A} B=${testCase.B} Cin=${testCase.Cin} → Sum=${actualSum}/${testCase.Sum} Cout=${actualCout}/${testCase.Cout}`);
    }
    
    const resultText = `Test Results (${passedTests}/8 passed):\n${results.join('\n')}`;
    showTestResult(resultText, passedTests === 8);
}

function testSingleFullAdderCase() {
    const level = levels[currentLevel];
    if (!level || level.levelChecker !== 'fulladder') {
        showTestResult('This tester is only available for the full adder level.', false);
        return;
    }
    
    const inputA = document.getElementById('inputA').checked ? 1 : 0;
    const inputB = document.getElementById('inputB').checked ? 1 : 0;
    const inputCin = document.getElementById('inputCin').checked ? 1 : 0;
    
    // Calculate expected results
    const expectedSum = (inputA !== inputB) !== inputCin ? 1 : 0;
    const expectedCout = ((inputA && inputB) || (inputB && inputCin) || (inputA && inputCin)) ? 1 : 0;
    
    // Set input values in circuit
    level.sources.forEach(source => {
        const sourceCell = grid[source.y][source.x];
        if (sourceCell) {
            switch (source.label) {
                case "A": sourceCell.value = inputA; break;
                case "B": sourceCell.value = inputB; break;
                case "Cin": sourceCell.value = inputCin; break;
            }
            sourceCell.powered = true;
        }
    });
    
    // Update circuit
    updateFlow();
    
    // Read actual outputs
    let actualSum = 0, actualCout = 0;
    level.outputs.forEach(output => {
        const outputCell = grid[output.y][output.x];
        if (outputCell && outputCell.type === CELL_TYPES.OUTPUT && outputCell.powered) {
            if (output.label === "Sum") actualSum = outputCell.value;
            else if (output.label === "Cout") actualCout = outputCell.value;
        }
    });
    
    const sumCorrect = actualSum === expectedSum;
    const coutCorrect = actualCout === expectedCout;
    const passed = sumCorrect && coutCorrect;
    
    const status = passed ? '✓ PASS' : '✗ FAIL';
    const resultText = `${status}\nInputs: A=${inputA} B=${inputB} Cin=${inputCin}\nExpected: Sum=${expectedSum} Cout=${expectedCout}\nActual: Sum=${actualSum} Cout=${actualCout}`;
    
    showTestResult(resultText, passed);
}

function showTestResult(text, success) {
    const resultsEl = document.getElementById('testResults');
    if (resultsEl) {
        resultsEl.textContent = text;
        resultsEl.style.color = success ? '#00ff00' : '#ff4444';
    }
}

function showLevelSpecificUI(level) {
    // Hide all special UI elements first
    document.getElementById('ledDisplay').style.display = 'none';
    document.getElementById('traceDisplay').style.display = 'none';
    document.getElementById('truthTableTester').style.display = 'none';
    
    if (!level || !level.levelChecker) return;
    
    switch (level.levelChecker) {
        case 'counter2bit':
        case 'timer3pulse':
            document.getElementById('ledDisplay').style.display = 'block';
            break;
        case 'delay2cycle':
            document.getElementById('traceDisplay').style.display = 'block';
            break;
        case 'fulladder':
            document.getElementById('truthTableTester').style.display = 'block';
            break;
    }
}