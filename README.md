# CodesignBot

CodesignBot is a collaborative design assistant for Miro. It turns design discussions, voice recordings, and uploaded audio into structured proposals, critiques, and sticky notes.

## Features

- Connect and work with Miro boards
- Transcribe voice recordings and audio files
- Generate design proposals and critiques with AI
- Store analyses and agent memory with Firebase and Firestore
- Use OpenAI, Claude, or Gemini for designer role play

## Getting started

### Requirements

- Node.js 18.18+
- npm
- A Miro developer app
- An OpenAI API key

### Install

```bash
git clone https://github.com/HowardHan99/codesignbot.git
cd codesignbot
npm ci
```

Create a `.env` file:

```env
NEXT_PUBLIC_MIRO_CLIENT_ID="your_miro_client_id"
MIRO_CLIENT_ID="your_miro_client_id"
MIRO_CLIENT_SECRET="your_miro_client_secret"
MIRO_REDIRECT_URL="http://localhost:3000/api/miro/redirect"
NEXT_PUBLIC_MIRO_BOARD_ID="your_board_id"

OPENAI_API_KEY="your_openai_api_key"
```

Start the app:

```bash
npm start
```

Then open [http://localhost:3000](http://localhost:3000).

## Miro setup

1. Create an app in the [Miro Developer Platform](https://developers.miro.com/).
2. Set the app URL to `http://localhost:3000`.
3. Set the OAuth redirect URL to `http://localhost:3000/api/miro/redirect`.
4. Enable `board:read` and `board:write` permissions.
5. Copy the client ID, client secret, and board ID into `.env`.

The app organizes content into named frames such as `Design-Challenge`, `Design-Proposal`, `Agent-Response`, `Thinking-Dialogue`, and `Consensus`. Frame names can be changed in `src/utils/config.ts`.

## Optional configuration

Add only the providers you plan to use:

```env
ANTHROPIC_API_KEY="your_anthropic_api_key"
GOOGLE_GEMINI_API_KEY="your_gemini_api_key"

AZURE_OPENAI_API_KEY="your_azure_openai_api_key"
AZURE_OPENAI_ENDPOINT="https://your-resource.openai.azure.com"
AZURE_OPENAI_API_VERSION="2024-12-01-preview"
```

For Firestore Admin SDK features such as server-side vector search:

```env
GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account.json"
```

The Firebase client configuration is in `src/utils/config.ts`. Firestore rules and indexes are defined in `firestore.rules` and `firestore.indexes.json`.

Never commit API keys, OAuth tokens, `.env` files, or service-account credentials.

## Commands

```bash
npm start       # Start the development server
npm run build   # Create a production build
```

## License

MIT
