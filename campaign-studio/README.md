# Campaign Studio

An HTML email campaign generator for eCommerce Category Managers. Powered by OpenAI Codex.

## Features

- **Product-to-Campaign Generation**: Paste product details, get 3 professionally-designed HTML emails (Launch, Promo, Abandoned Cart) plus a campaign strategy brief
- **Live Email Editing**: Edit any email with natural language instructions on the same Codex thread
- **Email-Client Compatible**: All emails use table-based layouts with inline CSS for perfect rendering in Gmail, Outlook, and Apple Mail
- **Persistent Campaigns**: All campaigns saved to SQLite database with thread IDs for continued editing

## Tech Stack

- Next.js 14 (App Router)
- TypeScript
- Tailwind CSS
- OpenAI Codex SDK (blocking mode, no streaming)
- Better-SQLite3
- Iron Session (authentication)

## Setup

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables in `.env.local`:
```bash
SESSION_SECRET=your-32-character-secret-here
OPENAI_API_KEY=sk-your-key-here
```

3. Run development server:
```bash
npm run dev
```

4. Open http://localhost:3000

## Project Structure

```
campaign-studio/
├── app/
│   ├── page.tsx                        # Login/register
│   ├── dashboard/page.tsx              # Campaign list
│   ├── campaign/
│   │   ├── new/page.tsx                # Product input form
│   │   └── [id]/page.tsx               # Email preview grid + edit panel
│   ├── api/
│   │   ├── auth/                       # Login/register endpoints
│   │   └── campaign/
│   │       ├── route.ts                # POST: create campaign
│   │       └── [id]/
│   │           ├── route.ts            # GET: fetch campaign
│   │           └── edit/route.ts       # POST: edit email
│   └── layout.tsx
├── lib/
│   ├── auth.ts                         # Session management
│   ├── db.ts                           # Database operations
│   ├── codex.ts                        # Codex integration
│   ├── schemas.ts                      # Output schema for Codex
│   └── types.ts                        # TypeScript types
├── components/
│   ├── auth-form.tsx                   # Login/register UI
│   ├── nav-bar.tsx                     # Navigation bar
│   └── ui/                             # Shadcn UI components
└── workspace-template/
    ├── AGENTS.md                       # Codex agent instructions
    └── rules/
        └── email-html-rules.md         # HTML email best practices
```

## How It Works

### Campaign Generation

1. User enters product details (title, description, features, price, image)
2. Server creates a temporary workspace directory
3. Copies template files (AGENTS.md, email-html-rules.md) into workspace
4. Writes product data as JSON to workspace/input/product.json
5. Starts a Codex thread pointing at the workspace
6. Codex reads the rules and product data
7. Generates 3 HTML emails + campaign brief via outputSchema
8. Server saves campaign to DB with thread ID
9. Client renders emails in sandboxed iframes

### Email Editing

1. User clicks "Edit" on any email
2. Types edit instruction (e.g., "Make the CTA button green")
3. Server resumes the same Codex thread
4. Codex applies edit to the specified email only
5. Returns updated campaign (all 3 emails + brief)
6. Client updates the preview

## Database Schema

**users**
- id (TEXT PRIMARY KEY)
- username (TEXT UNIQUE)
- password_hash (TEXT)
- created_at (TEXT)

**campaigns**
- id (TEXT PRIMARY KEY)
- user_id (TEXT FK)
- thread_id (TEXT) - Codex thread ID for editing
- product_input (JSON) - Original product data
- campaign_output (JSON) - Generated emails + brief
- created_at (TEXT)
- updated_at (TEXT)

## Codex Integration

The Codex integration is intentionally simple:

- **No streaming**: Uses `thread.run()` (blocking) for predictable behavior
- **No file writes**: All output returned via outputSchema
- **Workspace cleanup**: Temp directories cleaned up after generation
- **Thread persistence**: Thread ID stored in DB for continued editing

## Email HTML Rules

All generated emails follow strict compatibility rules:

- Table-based layouts (no flexbox/grid)
- Inline CSS on all elements
- Max width 600px
- Bulletproof CTA buttons (table+td+a pattern)
- Dark mode support via media queries
- Preheader text with hidden span
- Absolute image URLs with alt text

## Development Notes

- Auth is basic username/password (upgrade to OAuth for production)
- No rate limiting yet (add for production)
- No queue system (generation is synchronous)
- Basic error handling (improve for production)
- No tests yet

## License

MIT
