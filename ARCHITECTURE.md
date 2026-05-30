# SCADA Digital Twin — Documentação Completa

## Índice / Index / Оглавление
1. [Propósito do Sistema](#propósito-do-sistema--system-purpose--назначение-системы)
2. [Arquitetura em Camadas](#arquitetura-em-camadas--layered-architecture--многоуровневая-архитектура)
3. [Fluxo de Dados](#fluxo-de-dados--data-flow--поток-данных)
4. [Propósito do Grafana](#propósito-do-grafana--grafana-purpose--назначение-grafana)
5. [Conceitos Principais (PT/EN/RU)](#conceitos-principais--main-concepts--основные-понятия)

---

## Propósito do Sistema / System Purpose / Назначение системы

**PT**: Sistema SCADA (Supervisory Control and Data Acquisition) completo para automação industrial. Monitorização em tempo real, gestão de alarmes, histórico de dados e visualização sinóptica de processos industriais.

**EN**: Complete SCADA (Supervisory Control and Data Acquisition) system for industrial automation. Real-time monitoring, alarm management, data history, and synoptic visualization of industrial processes.

**RU**: Полная система SCADA (диспетчерского управления и сбора данных) для промышленной автоматизации. Мониторинг в реальном времени, управление тревогами, история данных и синоптическая визуализация промышленных процессов.

---

## Arquitetura em Camadas / Layered Architecture / Многоуровневая архитектура

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           CAMADA 4: VISUALIZAÇÃO                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐                       │
│  │   HMI-Web    │  │   Grafana    │  │  InfluxDB    │                       │
│  │  (Next.js)   │  │  (Analytics) │  │   (UI/API)   │                       │
│  │   Port 3000  │  │   Port 3003  │  │   Port 8086  │                       │
│  └──────────────┘  └──────────────┘  └──────────────┘                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                           CAMADA 3: APLICAÇÃO                               │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    scada-server (NestJS)                            │   │
│  │  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌─────────────┐ │   │
│  │  │   Events   │  │  Alarms    │  │   Sensor   │  │   Influx    │ │   │
│  │  │  Gateway   │  │   Engine   │  │  Service   │  │  Service    │ │   │
│  │  │(WebSocket) │  │(Hysteresis)│  │  (Core)    │  │(Historian) │ │   │
│  │  └────────────┘  └────────────┘  └────────────┘  └─────────────┘ │   │
│  │                       Port 3001                                    │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────────────────────┤
│                           CAMADA 2: CAMPO / FIELD                           │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                     simulator (Node.js)                              │   │
│  │         Gera dados de processo a cada 1 segundo                     │   │
│  │              Port 3002 (HTTP → scada-server)                        │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────────────────────┤
│                           CAMADA 1: INFRAESTRUTURA                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐                       │
│  │    Docker    │  │     pnpm     │  │   TypeScript │                       │
│  │  (Containers)│  │  (Monorepo)  │  │   (Types)    │                       │
│  └──────────────┘  └──────────────┘  └──────────────┘                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Fluxo de Dados / Data Flow / Поток данных

**PT**: O simulador gera leituras de sensores (tank_1, temp_1) → envia via HTTP POST para o scada-server → o scada-server:
1. Persiste no InfluxDB (InfluxService)
2. Emite via WebSocket para o HMI-Web (EventsGateway)
3. Avalia alarmes (AlarmEngineService)
4. O Grafana consulta o InfluxDB diretamente via Flux queries

**EN**: The simulator generates sensor readings (tank_1, temp_1) → sends via HTTP POST to scada-server → scada-server:
1. Persists to InfluxDB (InfluxService)
2. Emits via WebSocket to HMI-Web (EventsGateway)
3. Evaluates alarms (AlarmEngineService)
4. Grafana queries InfluxDB directly via Flux queries

**RU**: Симулятор генерирует показания датчиков (tank_1, temp_1) → отправляет через HTTP POST в scada-server → scada-server:
1. Сохраняет в InfluxDB (InfluxService)
2. Передает через WebSocket в HMI-Web (EventsGateway)
3. Оценивает тревоги (AlarmEngineService)
4. Grafana напрямую запрашивает InfluxDB через Flux queries

```
simulator ──HTTP──► scada-server ──┬──► InfluxDB ◄──Flux── Grafana
                                   ├──► WebSocket ──► HMI-Web
                                   └──► Alarm Engine
```

---

## Propósito do Grafana / Grafana Purpose / Назначение Grafana

### O que é Grafana? / What is Grafana? / Что такое Grafana?

**PT**: Grafana é uma plataforma de análise e visualização de dados open-source. No nosso sistema SCADA, ele serve como o **dashboard de operador industrial** profissional.

**EN**: Grafana is an open-source data analytics and visualization platform. In our SCADA system, it serves as the **professional industrial operator dashboard**.

**RU**: Grafana — это платформа с открытым исходным кодом для анализа и визуализации данных. В нашей системе SCADA она служит **профессиональным щитком оператора**.

### Por que adicionamos Grafana? / Why did we add Grafana? / Зачем мы добавили Grafana?

| Aspecto / Aspect / Аспект | HMI-Web (Next.js) | Grafana |
|---------------------------|-------------------|---------|
| **Propósito** | Sinóptico em tempo real | Análise histórica e dashboards |
| **Refresh** | 1 segundo (WebSocket) | Configurável (5s padrão) |
| **Armazenamento** | Estado em memória | Query ao InfluxDB (time-series DB) |
| **Visualização** | SVG industrial (ISA-101) | Gráficos, gauges, tabelas |
| **Alarmes** | ACK em tempo real | Visualização histórica |
| **Uso típico** | Operador de planta | Engenheiro de processo / Gestor |

### O que o Grafana mostra? / What does Grafana show? / Что показывает Grafana?

1. **Gauges (Medidores)** — valor atual do nível do tanque e temperatura com cores de alerta
2. **Time Series (Séries temporais)** — histórico completo com agregação configurável
3. **Thresholds (Limites)** — linhas de alerta visuais (amarelo > 85%, vermelho > 95%)
4. **Auto-refresh** — atualização automática a cada 5 segundos

---

## Conceitos Principais / Main Concepts / Основные понятия

### 1. NestJS (Backend)

| Conceito PT | Concept EN | Понятие RU | Explicação PT | Explanation EN | Объяснение RU |
|-------------|------------|------------|---------------|----------------|---------------|
| **Dependency Injection (DI)** | Dependency Injection | Внедрение зависимостей | Padrão onde o framework injeta instâncias nas classes via constructor. Ex: `SensorService` recebe `InfluxService` automaticamente | Pattern where framework injects instances into classes via constructor. Ex: `SensorService` receives `InfluxService` automatically | Паттерн, где фреймворк внедряет экземпляры в классы через конструктор. Например: `SensorService` получает `InfluxService` автоматически |
| **Providers** | Providers | Провайдеры | Serviços, repositórios, factories que podem ser injetados. Registados em `@Module({ providers: [] })` | Services, repositories, factories that can be injected. Registered in `@Module({ providers: [] })` | Сервисы, репозитории, фабрики, которые можно внедрять. Регистрируются в `@Module({ providers: [] })` |
| **Controllers** | Controllers | Контроллеры | Classes que recebem HTTP requests e retornam responses. Decorador `@Controller()` | Classes that receive HTTP requests and return responses. `@Controller()` decorator | Классы, которые принимают HTTP-запросы и возвращают ответы. Декоратор `@Controller()` |
| **Decorators** | Decorators | Декораторы | `@Injectable()`, `@Controller()`, `@WebSocketGateway()` — metadata que altera comportamento | `@Injectable()`, `@Controller()`, `@WebSocketGateway()` — metadata that changes behavior | `@Injectable()`, `@Controller()`, `@WebSocketGateway()` — метаданные, изменяющие поведение |
| **WebSocket Gateway** | WebSocket Gateway | WebSocket шлюз | Componente que gere ligações Socket.IO. Decorador `@WebSocketGateway()` | Component that manages Socket.IO connections. `@WebSocketGateway()` decorator | Компонент, управляющий соединениями Socket.IO. Декоратор `@WebSocketGateway()` |
| **OnModuleDestroy** | OnModuleDestroy | OnModuleDestroy | Lifecycle hook chamado quando a app desliga. Usado para fechar conexões (ex: InfluxDB WriteApi) | Lifecycle hook called when app shuts down. Used to close connections (ex: InfluxDB WriteApi) | Хук жизненного цикла, вызываемый при завершении работы. Используется для закрытия соединений |
| **Module** | Module | Модуль | Agrupamento lógico de providers, controllers e imports. `@Module({})` | Logical grouping of providers, controllers and imports. `@Module({})` | Логическая группировка провайдеров, контроллеров и импортов. `@Module({})` |
| **Flux / InfluxDB** | Flux / InfluxDB | Flux / InfluxDB | Linguagem funcional para query de time-series. Ex: `from(bucket) |> range() |> filter()` | Functional language for time-series querying. Ex: `from(bucket) |> range() |> filter()` | Функциональный язык для запросов time-series. Пример: `from(bucket) |> range() |> filter()` |

### 2. Next.js (Frontend)

| Conceito PT | Concept EN | Понятие RU | Explicação PT | Explanation EN | Объяснение RU |
|-------------|------------|------------|---------------|----------------|---------------|
| **Pages Router** | Pages Router | Pages Router | Sistema de roteamento baseado em arquivos em `pages/`. `pages/index.tsx` = `/` | File-based routing system in `pages/`. `pages/index.tsx` = `/` | Файловая система маршрутизации в `pages/`. `pages/index.tsx` = `/` |
| **API Routes** | API Routes | API маршруты | Endpoints server-side em `pages/api/`. Executam no servidor (SSR). Ex: `/api/history` | Server-side endpoints in `pages/api/`. Execute on server (SSR). Ex: `/api/history` | Серверные эндпоинты в `pages/api/`. Выполняются на сервере (SSR). Пример: `/api/history` |
| **SSR (Server-Side Rendering)** | SSR | SSR | Código executa no servidor antes de enviar HTML ao cliente. API routes são sempre SSR | Code executes on server before sending HTML to client. API routes are always SSR | Код выполняется на сервере перед отправкой HTML клиенту. API routes всегда SSR |
| **React Hooks** | React Hooks | React хуки | `useState()`, `useEffect()` — funções para estado e lifecycle em componentes funcionais | `useState()`, `useEffect()` — functions for state and lifecycle in functional components | `useState()`, `useEffect()` — функции для состояния и жизненного цикла в функциональных компонентах |
| **Socket.IO Client** | Socket.IO Client | Socket.IO клиент | Biblioteca para WebSocket bidirecional. Conecta a `scada-server` para dados em tempo real | Library for bidirectional WebSocket. Connects to `scada-server` for real-time data | Библиотека для двунаправленного WebSocket. Подключается к `scada-server` для real-time данных |
| **Recharts** | Recharts | Recharts | Biblioteca de gráficos React. Usada no `HistoryChart` para séries temporais | React charting library. Used in `HistoryChart` for time series | Библиотека графиков для React. Используется в `HistoryChart` для временных рядов |
| **Monorepo / pnpm** | Monorepo / pnpm | Монорепозиторий / pnpm | Estrutura com múltiplos packages/apps partilhando dependências. `pnpm --filter hmi-web dev` | Structure with multiple packages/apps sharing dependencies. `pnpm --filter hmi-web dev` | Структура с несколькими пакетами/приложениями, разделяющими зависимости |

### 3. Docker / DevOps

| Conceito PT | Concept EN | Понятие RU | Explicação PT | Explanation EN | Объяснение RU |
|-------------|------------|------------|---------------|----------------|---------------|
| **Container** | Container | Контейнер | Ambiente isolado com app e dependências. Partilha kernel do host | Isolated environment with app and dependencies. Shares host kernel | Изолированная среда с приложением и зависимостями. Разделяет ядро хоста |
| **Docker Compose** | Docker Compose | Docker Compose | Orquestra múltiplos containers com um comando. `docker-compose up` | Orchestrates multiple containers with one command. `docker-compose up` | Оркестрация нескольких контейнеров одной командой. `docker-compose up` |
| **Volume** | Volume | Том | Persistência de dados fora do container. `grafana_data`, `influxdb_data` | Data persistence outside container. `grafana_data`, `influxdb_data` | Постоянное хранение данных вне контейнера. `grafana_data`, `influxdb_data` |
| **Port Mapping** | Port Mapping | Проброс портов | Liga portas do host às portas do container. `3003:3000` | Binds host ports to container ports. `3003:3000` | Связь портов хоста с портами контейнера. `3003:3000` |
| **Provisioning** | Provisioning | Провижининг | Configuração automática ao iniciar. Grafana carrega datasources e dashboards automaticamente | Automatic configuration on startup. Grafana loads datasources and dashboards automatically | Автоматическая конфигурация при запуске. Grafana загружает datasources и dashboards автоматически |
| **MTU** | MTU | MTU | Maximum Transmission Unit — tamanho máximo de pacote de rede. WSL2 precisa de 1400 | Maximum Transmission Unit — max network packet size. WSL2 needs 1400 | Maximum Transmission Unit — максимальный размер сетевого пакета. WSL2 требуется 1400 |
| **Registry Mirror** | Registry Mirror | Зеркало реестра | Servidor alternativo para download de imagens. `mirror.gcr.io` para Docker Hub | Alternative server for image downloads. `mirror.gcr.io` for Docker Hub | Альтернативный сервер для загрузки образов. `mirror.gcr.io` для Docker Hub |
| **Layer Caching** | Layer Caching | Кэширование слоёв | Docker reutiliza camadas já descarregadas, acelerando builds | Docker reuses already downloaded layers, speeding up builds | Docker повторно использует уже скачанные слои, ускоряя сборки |

### 4. SCADA / Industrial Concepts

| Conceito PT | Concept EN | Понятие RU | Explicação PT | Explanation EN | Объяснение RU |
|-------------|------------|------------|---------------|----------------|---------------|
| **HMI** | HMI | HMI | Human-Machine Interface — interface gráfica para operadores | Human-Machine Interface — graphical interface for operators | Human-Machine Interface — графический интерфейс для операторов |
| **Historian** | Historian | Историк | Banco de dados time-series para valores de processo. InfluxDB é nosso historian | Time-series database for process values. InfluxDB is our historian | База данных временных рядов для значений процесса. InfluxDB — наш historian |
| **Sinóptico** | Synoptic / Mimic | Синоптика | Representação gráfica do processo industrial (tanques, válvulas, bombas) | Graphical representation of industrial process (tanks, valves, pumps) | Графическое представление промышленного процесса (танки, клапаны, насосы) |
| **Alarme** | Alarm | Тревога | Condição anormal que requer atenção. Com severidade (INFO, WARNING, CRITICAL) | Abnormal condition requiring attention. With severity (INFO, WARNING, CRITICAL) | Аномальное состояние, требующее внимания. С уровнем серьезности |
| **ACK (Acknowledge)** | Acknowledge | Квитирование | Confirmação por operador de que viu o alarme. `acknowledged: true` | Operator confirmation that they saw the alarm. `acknowledged: true` | Подтверждение оператором, что он видел тревогу. `acknowledged: true` |
| **Hysteresis** | Hysteresis | Гистерезис | Faixa morta para evitar oscilação de alarmes (flapping). Ex: alta em 95%, limpa em 90% | Deadband to prevent alarm oscillation (flapping). Ex: high at 95%, clear at 90% | Мёртвая зона для предотвращения колебаний тревог. Напр: высокая при 95%, снятие при 90% |
| **ISA-101** | ISA-101 | ISA-101 | Norma de design HMI: cores só para alarmes, fundo cinza neutro, alta performance | HMI design standard: colors only for alarms, neutral gray background, high performance | Стандарт дизайна HMI: цвета только для тревог, нейтральный серый фон |
| **Tag** | Tag | Тег | Identificador único de instrumento. Ex: `TK-101` (Tank), `TE-101` (Temperature Element) | Unique instrument identifier. Ex: `TK-101` (Tank), `TE-101` (Temperature Element) | Уникальный идентификатор прибора. Напр: `TK-101` (Tank), `TE-101` |
| **Process Variable (PV)** | Process Variable | Переменная процесса | Valor medido de um sensor: `{ id, name, value, unit, timestamp }` | Measured sensor value: `{ id, name, value, unit, timestamp }` | Измеренное значение датчика: `{ id, name, value, unit, timestamp }` |

---

## Comandos Úteis / Useful Commands / Полезные команды

### Desenvolvimento / Development / Разработка

```bash
# Iniciar todos os serviços de desenvolvimento
pnpm --filter hmi-web dev &
pnpm --filter scada-server start:dev &
pnpm --filter simulator dev &

# Ou individualmente
pnpm --filter scada-server start:dev    # NestJS watch mode
pnpm --filter hmi-web dev               # Next.js dev server
pnpm --filter simulator dev             # Node.js ts-node-dev
```

### Docker / Docker / Docker

```bash
cd infrastructure/docker

# Iniciar tudo
docker compose up -d

# Iniciar serviço específico
docker compose up -d influxdb
docker compose up -d grafana

# Ver logs
docker logs -f grafana
docker logs -f influxdb

# Parar tudo
docker compose down
```

### Acessos / Access / Доступ

| Serviço | URL | Login |
|---------|-----|-------|
| HMI Web | http://localhost:3000 | — |
| SCADA Server API | http://localhost:3001 | — |
| InfluxDB UI | http://localhost:8086 | admin / admin123 |
| Grafana | http://localhost:3003 | admin / admin123 |

---

## Estrutura de Ficheiros / File Structure / Структура файлов

```
modern-scada-digital-twin-platform/
├── apps/
│   ├── hmi-web/              # Next.js — Interface operador
│   │   ├── components/       # Synoptic, HistoryChart, Tank, Valve, Pump
│   │   ├── pages/
│   │   │   ├── index.tsx     # Dashboard principal
│   │   │   └── api/history.ts # API route para queries InfluxDB
│   │   └── ...
│   ├── scada-server/         # NestJS — Backend core
│   │   ├── src/
│   │   │   ├── app.module.ts           # Módulo raiz
│   │   │   ├── sensor.service.ts       # Gestão de leituras
│   │   │   ├── alarm-engine.service.ts # Motor de alarmes
│   │   │   ├── influx.service.ts       # Escrita no InfluxDB
│   │   │   ├── events.gateway.ts       # WebSocket Socket.IO
│   │   │   └── ...
│   │   └── ...
│   └── simulator/            # Node.js — Simulador de campo
│       └── src/index.ts      # Gera dados cada 1s via HTTP
├── packages/
│   ├── types/                # Interfaces TypeScript partilhadas
│   ├── ui-configs/           # Cores, temas ISA-101
│   └── utils/                # Funções utilitárias
├── infrastructure/docker/
│   ├── docker-compose.yml    # Orquestração de containers
│   └── grafana/provisioning/ # Configuração automática Grafana
│       ├── datasources/influxdb.yml
│       └── dashboards/scada.json
└── README.md / ARCHITECTURE.md
```

---

## Próximos Passos Sugeridos / Suggested Next Steps / Предлагаемые следующие шаги

1. **Docker Completo** — Corrigir Dockerfiles para usar `pnpm` em vez de `npm` e rodar stack completo
2. **OPC-UA** — Substituir HTTP do simulator por protocolo industrial real (node-opcua)
3. **Modbus** — Adicionar gateway Modbus TCP/RTU para PLCs reais
4. **MQTT** — Integração com brokers MQTT para IoT devices
5. **Auth** — Autenticação JWT no scada-server e HMI
6. **Audit Trail** — Registo de todas as ações (quem, quando, o quê)

---

*Documento mantido atualizado conforme desenvolvimento do projeto.*
*Last updated: 2026-03-29*
