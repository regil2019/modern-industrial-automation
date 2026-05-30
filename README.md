# Modern SCADA Digital Twin Platform

A complete industrial automation and monitoring system for real-time control of industrial processes. This platform provides operators with a modern web interface to monitor equipment, control processes, and analyze historical data.

## 🎯 What This Project Does

This is a **SCADA (Supervisory Control and Data Acquisition)** system - think of it as a control center for industrial facilities like:
- Oil & gas plants
- Manufacturing factories
- Water treatment facilities
- Power generation stations

**Key Features:**
- 📊 **Real-time Dashboard** - Monitor multiple industrial units at once
- ⚡ **Process Control** - Start/stop pumps, open/close valves with safety interlocks
- 🚨 **Alarm Management** - Get instant alerts when something goes wrong
- 📈 **Historical Data** - Analyze trends and performance over time
- 🔄 **Digital Twin** - Simulate processes before real-world implementation

## 🏗️ System Architecture

The system is built as a modern web application with three main components:

```
┌─────────────────────────────────────────────────────────┐
│                    Web Browser (HMI)                    │
│              - Modern React/Next.js Interface            │
│              - Real-time Dashboards                     │
│              - Control Panels                           │
└────────────────────┬────────────────────────────────────┘
                     │ HTTP/WebSocket
┌────────────────────▼────────────────────────────────────┐
│              SCADA Server (Backend)                     │
│              - NestJS API Server                         │
│              - MQTT Communication                        │
│              - Modbus Integration                        │
│              - Data Processing                          │
└────────────────────┬────────────────────────────────────┘
                     │ MQTT/Modbus
┌────────────────────▼────────────────────────────────────┐
│              Industrial Equipment                        │
│              - PLCs (Programmable Logic Controllers)     │
│              - Sensors & Actuators                       │
│              - Pumps, Valves, Tanks                      │
└─────────────────────────────────────────────────────────┘
```

## 🛠️ Technologies Used

**Frontend (Web Interface):**
- Next.js 14 (React framework)
- TypeScript (type-safe code)
- Modern UI components

**Backend (Server):**
- NestJS (Node.js framework)
- TypeScript
- MQTT (messaging protocol)
- Modbus TCP (industrial communication)

**Infrastructure:**
- Docker (containerization)
- InfluxDB (time-series database)
- Grafana (visualization)
- Mosquitto (MQTT broker)

## 🚀 Quick Start

### Option 1: Docker (Recommended - Easiest)

```bash
# Clone the repository
git clone <repository-url>
cd modern-scada-digital-twin-platform

# Start everything with Docker
docker compose up -d

# Access the web interface
# Open browser: http://localhost:3000
```

### Option 2: Local Development

```bash
# Install dependencies
pnpm install

# Start all services
pnpm dev:all

# Access the web interface
# Open browser: http://localhost:3000
```

## 📁 Project Structure

```
modern-scada-digital-twin-platform/
├── apps/
│   ├── hmi-web/          # Web interface (React/Next.js)
│   ├── scada-server/     # Backend server (NestJS)
│   └── simulator/        # Process simulator for testing
├── packages/
│   ├── types/            # Shared data types
│   ├── utils/            # Helper functions
│   ├── protocol/         # Communication protocols
│   └── ui-configs/       # UI styling
└── infrastructure/
    └── docker/           # Docker configuration
```

## 💡 Key Capabilities

### Multi-Tank Monitoring
- Monitor up to 10 industrial tanks simultaneously
- Real-time level, temperature, and pressure readings
- Visual indicators for pump and valve states
- Color-coded alarms (normal, warning, critical)

### Process Control
- Start/stop pumps with safety interlocks
- Open/close valves with position feedback
- Command history and logging
- FSM (Finite State Machine) for equipment states

### Detailed Analysis
- Click any tank for detailed GLP parameters
- Volume, density, mass calculations
- Pressure readings (suction/discharge)
- Runtime hours and maintenance intervals
- State indicators (powered, ready, overheating, etc.)

### Data Storage
- Time-series database for historical data
- Event journal for alarms and actions
- Grafana dashboards for visualization
- Export capabilities for analysis

## 🔧 Development

```bash
# Install dependencies
pnpm install

# Run individual services
pnpm dev:hmi        # Web interface (port 3000)
pnpm dev:server    # Backend (port 3001)
pnpm dev:simulator # Simulator (port 3002)

# Build for production
pnpm build:all

# Run tests
pnpm test
```

## 🌐 Access Points

After starting the system:

- **Web HMI:** http://localhost:3000
- **API Server:** http://localhost:3001
- **Grafana:** http://localhost:3003
- **MQTT Broker:** localhost:1883

## 📊 What Makes This Different

**Modern vs Traditional SCADA:**
- ✅ Web-based (no desktop software installation)
- ✅ Responsive design (works on tablets/mobile)
- ✅ Real-time updates (WebSocket)
- ✅ Modern UI/UX (not 1990s style)
- ✅ Containerized (easy deployment)
- ✅ Open source (customizable)

## 🤝 Contributing

This is a demonstration project showcasing modern industrial automation practices. Contributions are welcome!

## 📄 License

MIT License - Free to use for personal and commercial projects

## 👨‍💻 For Recruiters

**Technical Highlights:**
- Full-stack development (React + NestJS)
- Real-time communication (WebSocket, MQTT)
- Industrial protocols (Modbus TCP)
- Time-series data (InfluxDB)
- Containerization (Docker)
- Type-safe development (TypeScript)
- State machines for process control
- Modern monorepo architecture (pnpm)

**Business Value:**
- Reduces downtime with real-time monitoring
- Improves safety with automated interlocks
- Enables data-driven decisions
- Scalable architecture for growth
- Modern technology stack for maintainability