# `digital-twin-ai-frontend`

Frontend for TwinAI, a React + TypeScript application with authentication, email verification, real-time AI conversations, and chat history.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Demo](#2-demo)
3. [Screenshots](#3-screenshots)
4. [Key Features](#4-key-features)
5. [Tech Stack](#5-tech-stack)
6. [Product / User Flow](#6-product--user-flow)
7. [Architecture / Frontend Design](#7-architecture--frontend-design)
8. [Module Breakdown](#8-module-breakdown)
9. [Routing and Access Control](#9-routing-and-access-control)
10. [State Management and Data Flow](#10-state-management-and-data-flow)
11. [API Integration](#11-api-integration)
12. [UI/UX Highlights](#12-uiux-highlights)
13. [Environment Variables](#13-environment-variables)
14. [Getting Started / Local Setup](#14-getting-started--local-setup)
15. [Build and Deployment](#15-build-and-deployment)
16. [Engineering Highlights](#16-engineering-highlights)
17. [Future Enhancements](#17-future-enhancements)
18. [Author / Ownership](#18-author--ownership)

---

## 1. Project Overview

`digital-twin-ai-frontend` is a React + TypeScript single-page application for TwinAI. Users sign in or register, verify their email if needed, and access the chat workspace directly. Responses are streamed in real time over WebSocket, with conversation history and account settings available from the sidebar.

This frontend also works well as an interview-ready product demo because it showcases production-style routing, guarded access flows, context-driven state, API service layering, and real-time interaction patterns.

---

## 2. Demo

### Chat Flow Demo

![TwinAI Full Demo](docs/gif/prompt-demo.gif)

---

## 3. Screenshots

### Landing Page
![Landing Page](docs/screenshots/landing-page.png)
*Marketing entry screen with a clear “Start Chatting” CTA.*

### Sign In / Sign Up
![Sign In](docs/screenshots/sign-in.png)
*Unified auth screen with login/register flow.*

### Email Verification
![Email Verification](docs/screenshots/email-verification.png)
*OTP verification UI with resend timer.*

### Chat Workspace (Empty State)
![Chat Home](docs/screenshots/chat-home.png)
*Prompt suggestions, recent chats, and message composer.*

### Conversation View
![Conversation View](docs/screenshots/conversation-view.png)
*Rendered conversation thread with markdown AI output.*

### Chat History
![Chat History](docs/screenshots/chat-history.png)
*Searchable conversation list with delete action.*

### Settings (Optional)
![Settings](docs/screenshots/settings.png)
*Account info, password change entry point, and account deletion.*

---

## 4. Key Features

- Public landing page with signed-in shortcut behavior
- Authentication flow (register + login) with JWT storage
- Email verification flow and forgot-password OTP flow
- Password reset UX for both authenticated and forgot-password users
- Protected route system for authenticated and verified users
- Real-time twin chat via STOMP/SockJS WebSocket stream
- Incremental streaming message rendering (`DELTA` / `DONE` events)
- Chat session support with dynamic `/chat/:sessionId` routing
- Conversation history with search, pagination-backed loading, and deletion
- Settings screen with account info, password change, and delete account action
- Speech-to-text input support using the browser Web Speech API
- Shared layout with recent chats panel and user menu
- Loading, empty, error, and confirmation states across major screens

---

## 5. Tech Stack

- React 19
- TypeScript
- React Router (`react-router-dom`)
- Axios (HTTP client + interceptor)
- Context API (Auth, WebSocket session)
- STOMP over SockJS (`@stomp/stompjs`, `sockjs-client`)
- Tailwind CSS
- Lucide React (icons)
- React Hot Toast (notifications)
- JWT decode (`jwt-decode`)
- React Markdown + `remark-gfm` (AI response rendering)
- CRA toolchain (`react-scripts`)
- Docker (multi-stage build)
- Nginx (static hosting + `/api` and `/ws` reverse proxy)

---

## 6. Product / User Flow

1. User lands on `/` and clicks **Start Chatting**.
2. If unauthenticated, user goes to `/auth` for login or registration.
3. Unverified users are routed to verification request / OTP flow (`/user/email`, `/account/verify`).
4. Verified users enter the chat workspace (`/chat` or `/chat/:sessionId`) directly.
5. User can browse or delete conversations in `/history`.
6. User can manage the account in `/settings`.

---

## 7. Architecture / Frontend Design

The app uses feature-oriented pages, reusable UI components, context-based state, and service modules for API/WebSocket integration.

- **Pages**: product screens under `src/app` and `src/features`
- **Components**: shared building blocks such as layout, loaders, and reusable UI
- **Routes**: centralized route map in `App.tsx`
- **Context**: global auth and websocket providers
- **API Layer**: domain-specific modules under `src/features`, with shared HTTP and cache infrastructure under `src/shared/api`
- **Chat Hooks/Services**: streaming behavior split into reusable hooks, services, and types
- **Utils**: token decode and API error normalization helpers

```mermaid
flowchart LR
  App["App.tsx Routes"] --> Guard["PrivateRoute"]
  App --> Public["Public Pages"]
  Guard --> Private["Private Pages (Layout)"]
  Private --> Ctx["Auth / WebSocket Context"]
  Private --> Api["API Modules (axios + domain services)"]
  Private --> Ws["TwinSocket STOMP / SockJS"]
  Api --> Backend["Backend REST APIs"]
  Ws --> BackendWs["Backend /ws STOMP"]
```

---

## 8. Module Breakdown

### Core App

- `src/app/App.tsx` — route definitions, lazy loading, and suspense fallback
- `src/app/PrivateRoute.tsx` — guard for authenticated and verified users
- `src/app/GlobalContextProvider.tsx` — provider composition order (`AuthProvider` → `WebSocketProvider`)

### State Contexts

- `src/features/auth/AuthContext.tsx` — token bootstrap, user session state, logout
- `src/shared/websocket/WebSocketContext.tsx` — socket lifecycle, connection readiness, and event subscription fan-out

### API Services

- `src/shared/api/axios.ts` — base axios client and JWT header interceptor
- `src/shared/api/privateCache.ts` — authentication-session-scoped private cache
- `src/features/auth/api/authApi.ts` — auth, account verification, and account deletion endpoints
- `src/features/auth/api/passwordResetApi.ts` — forgot-password OTP and reset flows
- `src/features/chat/chatApi.ts` — session list, message history, and session deletion

### Main Screens

- `src/app/HomePage.tsx`
- `src/features/auth/pages/*`
- `src/features/chat/pages/*`
- `src/features/account/SettingsPage.tsx`

### Chat Submodules

- `src/shared/websocket/twinSocket.ts` — STOMP client wiring
- `src/features/chat/hooks/useMessageHandler.ts` — stream event handling
- `src/features/chat/hooks/useSpeechRecognition.ts` — browser speech-to-text integration
- `src/shared/websocket/types.ts` — shared websocket event/request types
- `src/features/chat/types.ts` — conversation and chat session types
- `src/features/chat/messageUtils.ts` — optimistic message helpers
- `src/features/auth/jwtUtils.ts` — token utilities

---

## 9. Routing and Access Control

### Public Routes

- `/` — Home
- `/auth` — Login / Register
- `/change/password` — Password change / reset screen depending on navigation state
- `/user/email` — Request verification/reset email flow
- `/account/verify` — OTP verification screen

### Private Routes

- `/chat`
- `/chat/:sessionId`
- `/history`
- `/settings`

### Access Rules

- `PrivateRoute` checks:
  - user exists (authentication required)
  - user is verified (verification required)
- Verified users can access the chat workspace directly.

---

## 10. State Management and Data Flow

This app uses **React Context + local component state**.

- `AuthContext`
  - stores `user` parsed from JWT
  - controls logout and session reset
- `WebSocketContext`
  - maintains one shared socket instance per logged-in user
  - exposes `isConnected`, `sendChat`, and `subscribe`

### Data Flow Pattern

1. A UI event triggers a page-level action.
2. The action calls an API service or sends a WebSocket event.
3. The result updates local state and/or shared context.
4. Route navigation and toasts provide user feedback.

---

## 11. API Integration

The frontend talks to the backend through domain service modules.

### Auth / Account

- `login`
- `register`
- `requestAccountVerificationOtp`
- `verifyAccountVerificationOtp`
- `deleteAccount`

### Password

- `requestPasswordResetOtp`
- `verifyPasswordResetOtp`
- `resetForgottenPassword`
- `resetAuthenticatedUserPassword`

### Chat

- `getAllChatSessions`
- `getChatHistory`
- `deleteChatSession`

### Real-Time Chat

- STOMP publish to `/app/twin.chat`
- Subscribe to `/user/queue/twin.events`

### Client Setup

- `axios` base URL comes from `REACT_APP_API_URL` (fallback `/api`)
- WebSocket URL comes from `REACT_APP_WS_URL` (fallback `/ws`)
- JWT token is read from `localStorage` and attached by interceptor for non-public API calls

---

## 12. UI/UX Highlights

- Cohesive dark-first visual identity with gradient accents
- Direct onboarding from landing and verification to chat
- Chat-first workspace with suggested prompts for zero-state engagement
- Streaming conversation rendering and markdown display for rich responses
- Sidebar with recent sessions to improve chat continuity
- Searchable history with optimistic deletion and rollback behavior
- Dedicated account safety actions (password update + delete confirmation)

---

## 13. Environment Variables

| Variable | Required | Purpose | Example |
|---|---|---|---|
| `REACT_APP_API_URL` | Yes (recommended) | Base URL for REST API client | `http://localhost:8080/api` |
| `REACT_APP_WS_URL` | Yes (recommended) | WebSocket/STOMP endpoint URL | `http://localhost:8080/ws` |

Notes:
- If unset, the frontend defaults to relative paths `/api` and `/ws`
- `.env.local` exists in the repo with local development values

---

## 14. Getting Started / Local Setup

### Prerequisites

- Node.js 18+ (Node 20 recommended)
- npm
- Running backend service compatible with the expected APIs and WebSocket endpoints

### Install and Run

```bash
git clone <your-repo-url>
cd digital-twin-ai-frontend
npm install
```

Create or update local env:

```bash
# .env.local
REACT_APP_API_URL=http://localhost:8080/api
REACT_APP_WS_URL=http://localhost:8080/ws
```

Start the dev server:

```bash
npm start
```

Build the production bundle:

```bash
npm run build
```

Run tests (CRA default):

```bash
npm test
```

Notes:
- No dedicated `lint` script is currently defined in `package.json`

---

## 15. Build and Deployment

Currently implemented deployment assets:

- **CRA build output** via `react-scripts build` (outputs to `build/`)
- **Docker multi-stage build**
  - Stage 1: Node image builds static assets
  - Stage 2: Nginx image serves built files
- **Nginx template-based runtime proxying**
  - `/api` proxied to `${BACKEND_UPSTREAM}/api`
  - `/ws` proxied to `${BACKEND_UPSTREAM}/ws`

Dockerfile default:

- `BACKEND_UPSTREAM=backend:8080`

This allows frontend and backend composition behind one Nginx origin.

### Docker Hub

Prebuilt Docker image for the frontend is available on Docker Hub:

- Docker Hub: - [Frontend Image on Docker Hub](https://hub.docker.com/repository/docker/chinmay189jain/digital-twin-ai-frontend)

Pull the image:

```bash
docker pull chinmay189jain/digital-twin-ai-frontend:latest
```

---

## 16. Engineering Highlights

This is a strong interview-facing frontend project because it demonstrates:

- multi-step onboarding and gated access UX
- authentication-aware route protection and session bootstrap
- context-driven state modeling for auth and real-time messaging
- real-time AI chat integration over STOMP/SockJS
- service-layer API design with reusable domain modules
- practical UI states: loading, empty, error, optimistic update rollback
- product-oriented dashboard layout with session continuity and account controls
- deploy-ready packaging with Docker and Nginx reverse proxy

---

## 17. Future Enhancements

- Add robust automated tests for route guards, API states, and chat event flows
- Improve mobile-first behavior in dense workspace screens
- Fix and harden API interceptor public-path matching edge cases
- Add accessibility improvements (ARIA coverage, contrast, keyboard navigation audits)
- Add explicit reconnect/backoff and network-state indicators in chat UI
- Add analytics / telemetry hooks for key product funnels
- Add optional theme controls (currently dark styling is primary)

---

## 18. Author / Ownership

- **Author**: `CHINMAY JAIN`
- **Project**: `digital-twin-ai-frontend`
- **Ownership**: Maintained by the project author and contributors in this repository
