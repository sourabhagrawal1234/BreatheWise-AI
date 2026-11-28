# BreatheWise AI
### Your Intelligent Urban Air Quality & Family Safety Assistant

Developed for **PromptWars: Virtual Challenge 06 — Build an Urban Air Quality Assistant**.

BreatheWise AI is a full-stack environmental intelligence platform combining verified air quality observations (**CPCB / data.gov.in**, **OpenAQ API v3**, and **Open-Meteo**), deterministic Indian National AQI classification, explainable **Google Gemini AI** reasoning (`@google/genai`), household safety planning, role-based **User / Staff / Admin** portals, and **Razorpay** test-mode membership billing.

---

## Core Engineering Principles
- **No Fabricated Readings**: Never hardcodes fake live AQI numbers or merges incompatible OpenAQ raw concentrations into official CPCB AQI.
- **Explicit Freshness**: Classifies observations as `Fresh`, `Delayed`, `Stale`, or `Unavailable`.
- **Explainable, Non-Medical AI**: Grounded Gemini Copilot outputs cite exact measurements, timestamps, limitations, and practical indoor/outdoor alternatives.
- **Free Public Core**: Live AQI, city/station search, interactive map, pollutant guides, and basic AI guidance remain free for everyone.
- **Server-Verified Razorpay Billing**: Integer paise pricing on backend, HMAC SHA-256 Checkout & Webhook verification, idempotent fulfillment, refunds, and PDF receipts.

---

## Project Structure
```text
BreatheWise-AI/
├── frontend/          # React 18 + Vite + Tailwind CSS + Leaflet + Recharts + RHF + Zod
├── backend/           # Node.js + Express + Mongoose + JWT + Gemini + Razorpay + PDFKit
├── docs/              # ER, DFD (0/1/2), UML, Activity, Architecture, Deployment, Submission docs
├── Dockerfile         # Multi-stage production container for Google Cloud Run
└── README.md
```

---

## Quick Start
### 1. Configure Environment
- Copy `backend/.env.example` to `backend/.env` and fill in `MONGODB_URI`, `JWT_SECRET`, and optional API keys (`DATA_GOV_IN_API_KEY`, `OPENAQ_API_KEY`, `GEMINI_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`).
- Copy `frontend/.env.example` to `frontend/.env` (`VITE_API_BASE_URL` and optional public `VITE_RAZORPAY_KEY_ID`).

### 2. Install & Run
```bash
# Backend
cd backend
npm install
npm run dev

# Frontend (in another terminal)
cd frontend
npm install
npm run dev
```

### 3. Run Automated Tests
```bash
cd backend
npm test
```

### 4. Build Production Frontend
```bash
cd frontend
npm run build
```

---

## Documentation
- [ER Diagram](docs/ER-Diagram.md)
- [DFD Level 0](docs/DFD-Level-0.md) | [DFD Level 1](docs/DFD-Level-1.md) | [DFD Level 2](docs/DFD-Level-2.md)
- [UML Use Case](docs/UML-Use-Case.md) | [UML Class](docs/UML-Class-Diagram.md) | [UML Sequence](docs/UML-Sequence-Diagram.md) | [Activity Diagrams](docs/Activity-Diagram.md)
- [Architecture & SRS](docs/Architecture-and-SRS.md)
- [Deployment Guide](docs/Deployment-Guide.md)
- [Competition Submission Kit](docs/Competition-Submission.md)
