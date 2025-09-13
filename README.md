# 🔌 Flow Master - Interactive Logic Gate Learning Game

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub Pages](https://img.shields.io/badge/demo-live-brightgreen)](https://stilesjesus.github.io/logic_gates)

An immersive, visual learning experience for digital logic and sequential circuits. Master logic gates through hands-on circuit building, from basic Boolean operations to advanced sequential systems like counters and arithmetic units.

## 🎮 Try It Live

**[🚀 Play Flow Master Now](https://stilesjesus.github.io/logic_gates)** *(Replace with your actual GitHub Pages URL)*

No installation required! Works on desktop, tablet, and mobile devices.

## ✨ Key Features

### 🎯 **Progressive Learning System**
- **Basic Logic Gates (Levels 1-5)**: Master OR, NOT, NAND, NOR, and XOR gates
- **Logic Puzzles (Levels 6-9)**: Complex routing challenges with multiple gates
- **🔥 Challenge Levels (10-13)**: Advanced sequential circuits including counters, timers, and arithmetic units

### 🛠️ **Interactive Circuit Builder**
- **Visual Drag & Drop**: Intuitive gate placement and wire routing
- **Real-time Simulation**: Watch signals flow through your circuits with instant visual feedback
- **Double-buffered Engine**: Stable simulation of feedback loops and sequential logic
- **Gate Budget System**: Learn engineering constraints and optimization

### 📱 **Responsive Design**
- **Mobile-First**: Optimized for smartphones and tablets
- **Touch-Friendly**: Large buttons and intuitive touch controls
- **Adaptive Layout**: Seamlessly adjusts to any screen size
- **Cross-Platform**: Works on all modern browsers

### 🧪 **Advanced Features**
- **Clock-based Simulation**: Build and test sequential circuits
- **Truth Table Verification**: Automated testing for complex circuits
- **LED Displays**: Binary and decimal output visualization
- **Signal Tracing**: Monitor timing relationships in delay circuits

## 🎓 What You'll Learn

### Fundamental Concepts
- ✅ Boolean algebra and truth tables
- ✅ Digital circuit construction principles
- ✅ Combinational vs. sequential logic
- ✅ Clock-based systems and timing
- ✅ Feedback loops and state machines
- ✅ Binary arithmetic and counting systems

### Advanced Topics
- 🔧 **Sequential Circuit Design**: Build flip-flops and latches from basic gates
- ⏱️ **Counter Circuits**: Create binary counters with proper state transitions
- 🔄 **Timing Circuits**: Design precise delay and pulse generation systems
- ➕ **Arithmetic Logic**: Implement full adders and basic ALU components


## 🎮 How to Play

1. **🎯 Start with Tutorial**: Learn the basic controls and concepts
2. **📚 Master Basic Gates**: Progress through levels 1-5 to understand fundamental logic
3. **🧩 Solve Logic Puzzles**: Tackle increasingly complex routing challenges (levels 6-9)
4. **🔥 Challenge Yourself**: Take on advanced sequential circuits (levels 10-13)
5. **🏆 Perfect Your Solutions**: Optimize your circuits within gate budgets

## 🏗️ Level Breakdown

### 🟢 **Basic Logic Gates (Levels 1-5)**
Perfect for beginners learning Boolean logic:
- **Level 1**: OR Gate - "Output 1 when at least one input is 1"
- **Level 2**: NOT Gate - "Inverts the input signal"  
- **Level 3**: NAND Gate - "Output 0 only when both inputs are 1"
- **Level 4**: NOR Gate - "Output 1 only when both inputs are 0"
- **Level 5**: XOR Gate - "Output 1 when inputs are different"

### 🟡 **Logic Puzzles (Levels 6-9)**
Complex routing challenges using multiple gates with specific input/output requirements.

### 🔴 **Challenge Levels (Levels 10-13)** *Advanced*
Build sophisticated sequential circuits from basic components:

#### 🔄 **Level 10: 2-Bit Counter**
*Build a synchronous binary counter that cycles: 00→01→10→11→00...*
- **Challenge**: ≤8 gates | Available: NOT, XOR, AND, OR, NAND, NOR
- **Learn**: State machines, feedback loops, binary counting

#### ⏱️ **Level 11: 3-Pulse Timer**  
*Create a timer that outputs exactly 3 pulses then stops forever*
- **Challenge**: ≤8 gates | Pattern: 1,1,1,0,0,0...
- **Learn**: Conditional logic, finite state machines

#### 🔀 **Level 12: 2-Cycle Delay**
*Build a delay circuit where output = input delayed by 2 clock cycles*
- **Challenge**: ≤6 gates | Implement: OUT(t) = IN(t-2)
- **Learn**: Sequential data flow, D-latch construction

#### ➕ **Level 13: 1-Bit Full Adder**
*Implement binary addition with carry: A + B + Cin → Sum + Cout*
- **Challenge**: ≤10 gates | Verify all 8 truth table combinations
- **Learn**: Arithmetic logic, multi-output combinational circuits

## 🔧 Technical Architecture

### Double-Buffered Simulation Engine
```javascript
class SimulationEngine {
    step() {
        // Read from currentState, write to nextState
        const nextState = computeNextState(this.currentState);
        // Swap buffers atomically for stable sequential logic
        this.currentState = nextState;
    }
}
```

**Benefits:**
- ✅ No race conditions in feedback loops
- ✅ Deterministic behavior across clock cycles  
- ✅ Proper sequential element updates

### Automated Level Verification
- **🔢 Counter Levels**: Simulate 8 clock cycles, verify state sequence
- **⏱️ Timer Levels**: Check for exact pulse count and stop condition
- **🔀 Delay Circuits**: Property-based testing with random inputs
- **➕ Arithmetic Units**: Exhaustive truth table validation

## 🧪 Testing

Comprehensive test suite using **Vitest**:

```bash
npm test              # Run all tests
npm run test:ui       # Interactive test runner
npm run test:run      # Single test run
```

**Test Coverage:**
- `counter2.spec.js`: 2-bit counter logic and state transitions
- `pulses3.spec.js`: 3-pulse timer behavior and freeze conditions  
- `delay2.spec.js`: Property-based delay circuit testing
- `fulladder.spec.js`: Exhaustive arithmetic verification

## 🎯 Perfect For

- 🎓 **Computer Science Students**: Hands-on digital logic practice
- 👨‍🏫 **Educators**: Interactive teaching tool for digital systems courses
- 🔧 **Electronics Enthusiasts**: Understanding how computers work at the gate level
- 🧠 **Logic Puzzle Lovers**: Challenging circuit design problems
- 💻 **Anyone Curious**: About how digital technology actually works

## 🛠️ Technologies Used

- **Frontend**: Pure HTML5, CSS3, JavaScript (ES6+)
- **Graphics**: HTML5 Canvas for interactive circuit visualization
- **Testing**: Vitest with JSDOM for headless browser testing
- **Deployment**: GitHub Pages ready (static hosting)
- **Performance**: Optimized rendering with requestAnimationFrame

## 📁 Project Structure

```
logic_gates/
├── index.html          # Main game interface
├── script.js           # Core game logic (~3400 lines)
├── styles.css          # Responsive styling
├── package.json        # Dependencies and scripts
├── vitest.config.js    # Test configuration
├── tests/
│   └── engine/         # Circuit simulation tests
└── README.md           # This file
```

## 🤝 Contributing

We welcome contributions! Whether you want to:
- 🐛 Report bugs or suggest features
- 🎨 Improve the UI/UX design
- ➕ Add new levels or challenges
- 🧪 Expand the test suite
- 📚 Enhance documentation

**Getting Started:**
1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Make your changes and test thoroughly
4. Submit a pull request with a clear description

## 📜 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Inspired by classic digital logic education tools
- Built for the modern web with accessibility in mind
- Special thanks to the open-source community for testing frameworks and tools

---
