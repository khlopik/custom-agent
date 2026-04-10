# Custom Agent з детальним логуванням

Універсальний AI агент на TypeScript з використанням LangChain та OpenRouter, що включає систему детального логування кожного кроку валідації.

## Особливості

- **Детальне логування** кожного кроку валідації
- **Фабричний підхід** для валідаторів з логуванням
- **Конфігурована деталізація** для CLI
- **Окремі файли логів** для кожної сесії
- **Опціональне логування** через env змінні

## Встановлення

```bash
npm install
```

## Налаштування

1. Створіть файл `.env` на основі `.env.example`:

```bash
cp .env.example .env
```

2. Встановіть ваш OpenRouter API ключ у `.env`:

```
OPENROUTER_API_KEY=ваш_ключ_тут
```

## Використання

### CLI режим з різними рівнями деталізації

```bash
# Дефолтний режим
npm run cli

# Повне логування (verbose)
npm run cli:verbose

# Мінімальне логування
npm run cli:minimal
```

### Прямий виклик

```bash
# Без логування
npm start "Ваше питання тут"

# З логуванням
npm start "Ваше питання тут" --log

# Або
npm run start:log "Ваше питання тут"
```

### Dev режим

```bash
# Dev без логування
npm run dev

# Dev з логуванням
npm run dev:log
```

## Система логування

### Компоненти

1. **LoggerFactory** (`src/utils/logger.ts`) - фабрика логерів
2. **ValidatorFactory** (`src/validators/validatorsFactory.ts`) - фабрика валідаторів з логуванням
3. **CLI Detail Config** (`src/cli/config.ts`) - налаштування деталізації

### Рівні деталізації

```typescript
interface CLIDetailConfig {
  validationResults: boolean; // Результати валідації
  inputOutput: boolean; // Вхідні/вихідні повідомлення
  processingMetrics: boolean; // Метрики обробки
  fullDialogue: boolean; // Повний діалог
}
```

### Структура лог-файлів

Логи зберігаються в директорії `logs/` (або `test_logs/` для тестів) з форматом:

```
logs/agent_YYYY-MM-DD_HH-MM-SS.log
```

Приклад логів:

```
[2025-04-10T12:06:50.123Z] [INFO] [CLIAgent] Agent initialized
[2025-04-10T12:06:55.456Z] [VALIDATION] [Validator/QuestionDetector] Detected question: YES (information, confidence: 85%)
[2025-04-10T12:06:55.789Z] [VALIDATION] [Validator/ActionDetector] Detected action request: NO (none, confidence: 15%)
[2025-04-10T12:06:56.123Z] [INFO] [CLI/Input] User: Яка столиця України?
[2025-04-10T12:06:56.789Z] [INFO] [CLI/Output] Assistant: Столиця України - Київ.
```

## Архітектура

```
src/
├── agents/
│   ├── agent.ts           # Основний агент
│   └── orchestrator.ts    # Оркестратор (не використовується)
├── validators/
│   ├── questionDetector.ts
│   ├── actionDetector.ts
│   ├── assumptionChecker.ts
│   ├── validationAgent.ts
│   ├── validatorsFactory.ts  # Фабрика з логуванням
│   └── index.ts
├── utils/
│   └── logger.ts          # LoggerFactory
├── cli/
│   └── config.ts          # Налаштування деталізації
├── config/
│   ├── env.ts
│   └── llm.ts
├── cli.ts                 # CLI з детальним логуванням
└── index.ts               # Прямий виклик
```

## Налаштування через .env

```env
# OpenRouter Configuration
OPENROUTER_API_KEY=ваш_ключ

# Logging Configuration
LOG_ENABLED=true           # Увімкнути/вимкнути логування
LOG_TO_CONSOLE=true        # Вивід у консоль
LOG_TO_FILE=true           # Запис у файл
LOG_DIR=./logs             # Директорія для логів
LOG_LEVEL=debug           # Рівень логування
```

## Приклади використання

### 1. CLI з повним логуванням

```bash
npm run cli:verbose
> Яка столиця України?

# У консолі побачите:
🤖 Custom Agent v1.0
Session ID: 2025-04-10_12-06-50
Logging: ENABLED
Detail level: VERBOSE

> Яка столиця України?
[VALIDATION] [Validator/QuestionDetector] Detected question: YES (information, confidence: 92%)
[VALIDATION] [Validator/ActionDetector] Detected action request: NO (none, confidence: 8%)
[INFO] [CLI/Input] User: Яка столиця України?
[INFO] [CLI/Output] Assistant: Столиця України - Київ.
[DEBUG] [CLI/Metrics] Processing completed {processingTimeMs: 1234}

🤖: Столиця України - Київ.
```

### 2. Прямий виклик з логуванням

```bash
npm start "Створи файл test.txt" --log
📝 Response: Я не можу створити файл, оскільки працюю в режимі лише читання...

✅ Detailed logging enabled - check logs/ directory for full details
```

## Валідатори з логуванням

Кожен валідатор тепер логує:

- **Час обробки**
- **Результати детекції**
- **Метрики впевненості**
- **Типи запитів**

## Примітки

1. Логи автоматично створюються в окремому файлі для кожної сесії
2. Можна налаштувати рівень деталізації через CLI параметри
3. Логування можна повністю вимкнути через `LOG_ENABLED=false`
4. Файли логів не перезаписуються між сесіями

## Розширення

Додайте нові валідатори через `ValidatorFactory`:

```typescript
const factory = new ValidatorFactory({ enableLogging: true });
const questionDetector = factory.createQuestionDetector();
const result = await questionDetector("Ваш запит");
```
