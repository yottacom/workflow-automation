# Workflow Automation

AI-powered desktop automation tool that lets you record browser actions and create reusable workflows.

![Workflow Automation](https://via.placeholder.com/800x400?text=Workflow+Automation)

## Features

- 🎥 **Record Browser Actions** - Record clicks, typing, navigation, and more
- 🤖 **AI-Powered Workflow Generation** - AI analyzes recordings and creates robust workflows
- 📅 **Scheduling** - Run workflows on a schedule (cron expressions)
- 💻 **Terminal Access** - Execute shell commands as part of workflows
- 📁 **File Operations** - Read, write, move, and delete files
- 🔐 **Secure API Key Storage** - Keys encrypted with OS keychain
- 🌙 **Dark Mode** - Beautiful dark theme

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd workflow-automation

# Install dependencies
npm install

# Generate Prisma client
npm run db:generate

# Start development
npm run electron:dev
```

### Building for Production

```bash
# Build for all platforms
npm run build

# Build for specific platform
npm run build:win   # Windows
npm run build:mac   # macOS
npm run build:linux # Linux
```

## Usage

### 1. Configure API Keys

Go to **Settings** and add your OpenAI or Anthropic API key. Keys are stored securely using your system's keychain.

### 2. Record a Workflow

1. Go to **Recorder**
2. Click **Start Recording**
3. A browser window will open
4. Perform your actions (navigate, click, type, etc.)
5. Click **Stop Recording**
6. AI will analyze your actions and generate a workflow
7. Review and save the workflow

### 3. Run or Schedule

- **Run Manually**: Go to **Workflows**, select your workflow, click **Run**
- **Schedule**: Go to **Scheduler**, create a schedule with cron expression

## Architecture

```
workflow-automation/
├── electron/           # Electron main process
│   ├── main.ts        # App entry point
│   ├── preload.ts     # IPC bridge
│   ├── services/      # Backend services
│   │   ├── playwright.ts  # Browser automation
│   │   ├── recorder.ts    # Event recording
│   │   ├── terminal.ts    # Shell access
│   │   ├── ai.ts          # AI integrations
│   │   ├── workflow.ts    # Workflow engine
│   │   ├── scheduler.ts   # Cron scheduler
│   │   └── database.ts    # SQLite/Prisma
│   └── ipc/           # IPC handlers
├── src/               # React frontend
│   ├── components/    # UI components
│   ├── pages/         # Page components
│   ├── stores/        # Zustand stores
│   └── lib/           # Utilities
├── content-scripts/   # Browser injection scripts
└── prisma/            # Database schema
```

## Workflow Step Types

| Type | Actions | Description |
|------|---------|-------------|
| `browser` | launch, navigate, click, type, press, screenshot, scroll, select, download, upload | Browser automation |
| `terminal` | execute | Run shell commands |
| `file` | read, write, move, delete, mkdir, list | File operations |
| `ai` | analyze, decide, extract | AI-powered analysis |
| `wait` | delay | Pause execution |
| `condition` | if | Conditional branching |

## Workflow Variables

Use `{{variableName}}` in step parameters to reference variables:

```json
{
  "variables": {
    "username": "john",
    "targetUrl": "https://example.com"
  },
  "steps": [
    {
      "type": "browser",
      "action": "navigate",
      "params": { "url": "{{targetUrl}}" }
    }
  ]
}
```

## Cron Expressions

| Expression | Description |
|------------|-------------|
| `* * * * *` | Every minute |
| `*/5 * * * *` | Every 5 minutes |
| `0 * * * *` | Every hour |
| `0 9 * * *` | Daily at 9 AM |
| `0 9 * * 1-5` | Weekdays at 9 AM |
| `0 0 1 * *` | First of every month |

## Security

- API keys are encrypted using the OS keychain (Keychain on macOS, Credential Manager on Windows, libsecret on Linux)
- Database is stored locally in app data directory
- No data is sent to external servers except to configured AI providers

## Tech Stack

- **Electron** - Desktop framework
- **React** - UI framework
- **TypeScript** - Type safety
- **Playwright** - Browser automation
- **Prisma** - Database ORM
- **SQLite** - Local database
- **Tailwind CSS** - Styling
- **Radix UI** - UI primitives
- **xterm.js** - Terminal emulation
- **Zustand** - State management

## License

MIT
