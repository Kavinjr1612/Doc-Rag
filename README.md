<div align="center">

# 📚 DocRAG

### A local-first, browser-based AI research assistant powered by Retrieval-Augmented Generation

[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](https://opensource.org/licenses/MIT)

[Features](#-features) · [Tech Stack](#-tech-stack) · [Getting Started](#-getting-started) · [Usage](#-usage) · [Architecture](#-architecture) · [Contributing](#-contributing)

</div>

---

## 🌟 Overview

**DocRAG** is a fully client-side AI research assistant that lets you chat with your own documents — PDFs, spreadsheets, source code files — directly in the browser. Your files **never leave your machine**; all chunking, embedding, and semantic search is handled locally using [Transformers.js](https://huggingface.co/docs/transformers.js) and IndexedDB.

Ask questions, get summaries, explore a knowledge graph, and export polished research reports — all powered by your choice of **Groq**, **Gemini**, or a **local Ollama** model.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🔒 **Privacy-first** | All document processing runs in the browser. No file is ever uploaded to a server. |
| 🤖 **Multi-model support** | Groq (Llama 3, Mixtral), Google Gemini 2.5, and local Ollama models |
| 📄 **Multi-file type support** | PDFs, Word docs, CSV/Excel spreadsheets, and source code files |
| 🔍 **Semantic search** | Sentence-transformer embeddings with cosine similarity ranking |
| 💬 **Conversational Q&A** | Multi-turn chat with full context history & streaming responses |
| 🗺️ **Knowledge Graph** | Automatically extracts entities and relationships from your documents |
| 📊 **Data visualisation** | AI-generated Recharts visualisations from tabular data |
| 🗂️ **Isolated Workspaces** | Separate context tabs for Docs, Data, Code, and All |
| 💾 **Session persistence** | Workspaces auto-saved to localStorage; full session save/load as Markdown |
| 📤 **Export** | Export chat history and research reports as Markdown or HTML |
| 🌙 **Dark / Light mode** | Instant theme toggle with system preference detection |

---

## 🛠 Tech Stack

### Core
- **[React 18](https://react.dev/)** + **[TypeScript 5](https://www.typescriptlang.org/)** — UI framework
- **[Vite 5](https://vitejs.dev/)** — build tooling & dev server
- **[React Router v6](https://reactrouter.com/)** — client-side routing
- **[TanStack Query v5](https://tanstack.com/query)** — async state management

### AI & RAG
- **[@huggingface/transformers](https://huggingface.co/docs/transformers.js)** — in-browser sentence embeddings (WebGPU / WASM)
- **[Groq SDK](https://console.groq.com/)** — fast LLM inference (Llama 3, Mixtral)
- **[Google Gemini](https://ai.google.dev/)** — Gemini 2.5 Flash / Pro
- **[Ollama](https://ollama.com/)** — local model support

### Document Processing
- **[pdfjs-dist](https://mozilla.github.io/pdf.js/)** — PDF text extraction
- **[mammoth](https://github.com/mwilliamson/mammoth.js)** — Word (`.docx`) to text
- **[xlsx](https://github.com/SheetJS/sheetjs)** — spreadsheet parsing
- **[IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)** — local vector + chunk storage

### UI & Styling
- **[Tailwind CSS 3](https://tailwindcss.com/)** + **[shadcn/ui](https://ui.shadcn.com/)** — component library
- **[Radix UI](https://www.radix-ui.com/)** — accessible primitives
- **[Lucide React](https://lucide.dev/)** — icon set
- **[React Flow (@xyflow/react)](https://reactflow.dev/)** — knowledge graph visualisation
- **[Recharts](https://recharts.org/)** — data chart rendering
- **[Sonner](https://sonner.emilkowal.ski/)** — toast notifications

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** v18+ — [install via nvm](https://github.com/nvm-sh/nvm#installing-and-updating)
- An API key from [Groq](https://console.groq.com/) or [Google AI Studio](https://aistudio.google.com/), **or** a running [Ollama](https://ollama.com/) instance

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/your-username/Github_DocRag.git
cd Github_DocRag

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

The app will be available at **http://localhost:5173**.

### Environment Variables (Optional)

If you'd like to pre-configure API keys via environment variables, create a `.env.local` file:

```env
# .env.local — these are optional; keys can also be set in-app via the UI
VITE_GROQ_API_KEY=gsk_...
VITE_GEMINI_API_KEY=AIza...
```

> **Note:** API keys provided through the UI are stored in `localStorage` and never sent anywhere except the respective AI provider.

---

## 📖 Usage

### 1. Configure an AI Model
On first launch, DocRAG will prompt you to enter an API key or configure an Ollama endpoint. This only needs to be done once.

### 2. Upload Your Files
Click **Upload Document** in the sidebar, or drag-and-drop a file onto the main window. Supported formats:

| Category | File Types |
|---|---|
| 📄 Documents | `.pdf`, `.docx` |
| 📊 Data | `.csv`, `.xlsx`, `.xls` |
| 💻 Code | `.ts`, `.tsx`, `.js`, `.py`, `.java`, `.go`, `.rs`, `.html`, `.css`, `.json`, and more |

### 3. Ask Questions
Type a question in the search bar and hit Enter. DocRAG will:
1. Embed your query using a local sentence-transformer model
2. Retrieve the most semantically relevant chunks from your documents
3. Stream a grounded answer from your chosen AI model
4. Suggest follow-up questions automatically

### 4. Explore & Export
- **Summarize** — generate an AI summary of all active documents
- **Knowledge Graph** — visualise entity relationships extracted from your docs
- **Export Report** — download a consolidated Markdown research report
- **Save / Load Session** — snapshot and restore your entire workspace

---

## 🏗 Architecture

```
src/
├── components/          # Reusable UI components
│   ├── Sidebar.tsx          # Document manager, category switcher, history
│   ├── ChatHistory.tsx      # Conversation thread display
│   ├── KnowledgeGraph.tsx   # React Flow graph visualisation
│   ├── MarkdownRenderer.tsx # Streamed Markdown output with citation links
│   ├── PassageCard.tsx      # Source chunk display
│   ├── SettingsModal.tsx    # Model & RAG parameter configuration
│   └── ...
├── lib/                 # Core logic (no UI)
│   ├── local-rag.ts         # Document chunking, embedding, and vector search
│   ├── ai.ts                # Model routing (Groq / Gemini / Ollama), prompt builders
│   ├── knowledge-graph.ts   # Entity/relation extraction pipeline
│   ├── export.ts            # Markdown / HTML export utilities
│   ├── db.ts                # IndexedDB vector store abstraction
│   └── worker.ts            # Web Worker for off-thread embedding
├── hooks/               # Custom React hooks (useTheme, etc.)
├── pages/
│   └── Index.tsx            # Main application page & orchestration logic
└── App.tsx              # Router setup
```

### RAG Pipeline

```
File Upload → Text Extraction → Chunking → Embedding (WebWorker)
                                                    ↓
User Query → Query Embedding → Cosine Similarity Search → Top-K Chunks
                                                    ↓
                              Prompt Construction → LLM (Groq/Gemini/Ollama) → Streamed Answer
```

---

## 🧪 Testing

```bash
# Run unit tests
npm test

# Run in watch mode
npm run test:watch

# Run end-to-end tests (Playwright)
npx playwright test
```

---

## 🔧 Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Build production bundle |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit tests |
| `npm run test:watch` | Run Vitest in watch mode |

---

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/your-feature-name`
3. Make your changes and commit: `git commit -m 'feat: add some feature'`
4. Push to your fork: `git push origin feat/your-feature-name`
5. Open a Pull Request

Please ensure your code passes linting (`npm run lint`) before submitting.

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">

Made with ❤️ using React, TypeScript & open-source AI

</div>
