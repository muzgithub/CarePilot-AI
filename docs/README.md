# CarePilot AI — Documentation Index

All project documentation for the **MERN** CarePilot AI application lives here.

| Document | Audience | What it covers |
|----------|----------|----------------|
| [`CAREPILOT_MASTER_GUIDE.md`](./CAREPILOT_MASTER_GUIDE.md) | Everyone | Full product guide — vision, roles, modules, run, demo |
| [`CAREPILOT_KT_GUIDE.md`](./CAREPILOT_KT_GUIDE.md) | Engineers / QA / support | Knowledge transfer — architecture, **all flows**, APIs, ACL, handoff |
| [`CAREPILOT_COMPLETE_WORKFLOW.md`](./CAREPILOT_COMPLETE_WORKFLOW.md) | Trainers / QA | Click-path workflows for every role |
| [`CAREPILOT_PRESENTATION.md`](./CAREPILOT_PRESENTATION.md) | Presenters / judges | Slide-by-slide pitch + live demo script |
| [`MERN_REBUILD_PROMPT.md`](./MERN_REBUILD_PROMPT.md) | Builders | Original parity rebuild specification (historical) |

## Quick links

- Run app: see root [`../README.md`](../README.md)  
- Parity QA: `node scripts/parity-qa.mjs` from repo root (expect **29/29**)  
- UI: http://localhost:5180 · API: http://localhost:5000  
- Demo password: `Password@123`  
- Guided tours: `client/src/demo/tours.js` (▶ Watch demo)

## Suggested reading order

1. **New teammate:** Master Guide §§1–7 → KT §§1–6 → run the app  
2. **Presenter:** Presentation (all slides) → Master Guide live demo script  
3. **Deep handoff:** KT Guide end-to-end (Flows A–L + ACL) + parity QA  

## What’s new (post-parity hardening)

Documented across Master / KT / Workflow / Presentation:

- Role **ACL** on list APIs (`scopeFilters` — no `patient_id` escalation)
- **Assign** → notify patient + doctor
- **Book prefill** from Care Agent slot links + `GET /api/assignments/mine`
- Medical: **view** symptom forms; cannot create interviews or use payments
- Catch-all `/app/*` → **404** page

## Safety reminder

> This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.
