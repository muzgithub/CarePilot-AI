# CarePilot AI — Presentation Document (MERN)

**Use this markdown as your spoken script.**  
Each section = **one slide** (or one spoken beat). Keep the safety disclaimer visible on AI slides.

**Companions**

- Product depth: [`CAREPILOT_MASTER_GUIDE.md`](./CAREPILOT_MASTER_GUIDE.md)  
- Technical KT: [`CAREPILOT_KT_GUIDE.md`](./CAREPILOT_KT_GUIDE.md)  
- Click paths: [`CAREPILOT_COMPLETE_WORKFLOW.md`](./CAREPILOT_COMPLETE_WORKFLOW.md)  

**Demo password (footer on every demo slide):** `Password@123`

---

## Slide 1 — Title

**CarePilot AI**  
*Safe AI Care Navigation for Real Clinics*

**Built on MERN** — MongoDB · Express · React · Node.js

Tagline:

> We don’t diagnose disease.  
> We help people find the right care — faster and safer.

Presenter / team / event name

---

## Slide 2 — The problem

**Going to the hospital is confusing.**

- Patients don’t know **which department** to visit  
- Staff spend time **sorting** instead of caring  
- Wrong first stop → delay, cost, anxiety  
- Apps that “diagnose” are **unsafe** and lose trust  

**Question we answer:**  
*How do we guide care with AI — without pretending to be a doctor?*

---

## Slide 3 — Our solution

**CarePilot = AI Care Navigator + Full Clinic Loop**

1. Patient tells symptoms (type or **voice**)  
2. AI suggests a **department** (never a disease)  
3. **Care Agent** prepares doctor match — **human confirms** (patient + doctor notified)  
4. Patient **books** with doctor/slot **prefilled** from Care Agent  
5. Doctor visits, briefs with AI, issues prescription  
6. Medical staff **gives** medicines; admin manages stock  
7. Patient **pays**; everyone gets clear messages  

**Safety always on screen:**  
*Not a medical diagnosis. Consult a licensed professional.*

---

## Slide 4 — Why this wins (AI + product)

| What judges look for | What CarePilot shows |
|----------------------|----------------------|
| AI is central | Care Agent + routing + briefing + rewrite + Rx explain |
| Not just a chatbot | Multi-step **agent** with progress UI |
| Measurable AI | **Routing scoreboard** — Rules vs Gemini vs Gold |
| Multimodal | **Speak symptoms** (browser STT) |
| Responsible health AI | No diagnosis; disclaimer; human confirm |
| Real product | Auth, 4 roles, pharmacy, payments, notifications — live REST + MongoDB |
| Secure handoffs | Role ACL on lists; assign notify; book deep-links |
| Modern stack | Full **MERN** with rules fallback when Gemini is off |

---

## Slide 5 — Architecture

```text
React + Vite (:5180)
        │  /api + JWT Bearer
        ▼
Express API (:5000)
        │
   ┌────┴────┐
   ▼         ▼
MongoDB    Gemini (optional)
carepilot  + Rules fallback
```

- **Frontend:** role-aware UI, light/dark theme, guided demos  
- **Backend:** Express services + Mongoose models + `scopeFilters` ACL  
- **AI:** Gemini when configured; **rules always available**

---

## Slide 6 — Four roles, one story

| Role | Job in the story |
|------|------------------|
| **Patient** | Speak symptoms → book (prefill) → get medicines → pay |
| **Admin** | Run Care Agent → confirm doctor → approve stock → oversee |
| **Doctor** | Assignment alert → AI briefing → complete visit → issue Rx |
| **Medical** | Give medicines → request stock; view intake (no payments) |

Demo logins: `patient@` / `admin@` / `doctor@` / `medical@` `carepilot.local`

---

## Slide 7 — Master journey (diagram)

```text
Symptoms (voice)
    → Care Agent (confirm doctor + notify)
    → Book visit (prefilled)
    → Doctor briefing + complete + Issue Rx
    → Medical Give / patient order
    → Stock request → Admin approve
    → Pending payment → Patient pays
    → Messages + Journey timeline
```

**One continuous clinic loop — not isolated demos.**

---

## Slide 8 — Care Navigation Agent

**Multi-step agent (not one-shot chat)**

1. Read interview + lifestyle signals  
2. Suggest **department**  
3. Rank doctors with logins  
4. **Stop for human confirm** → notify patient + doctor  
5. Show **slot hints** as Book links (`doctor_id`, date, time)  

Live UI: progress steps + `needs_confirm` until admin selects a doctor.

---

## Slide 9 — AI scoreboard

**We measure routing — we don’t hide behind “AI magic.”**

- Golden cases  
- **Rules %** vs **Gemini %** vs gold labels  
- Works with Gemini **off** (rules path)

Open: **More → AI scoreboard** (`/app/ai-lab`)

---

## Slide 10 — Doctor desk

- Sees **assigned** patients only (ACL — no query escalation)  
- Assignment **message** when admin confirms  
- **AI briefing** (source: `gemini` or `rules`)  
- Complete visit: notes, optional rewrite, revisit date  
- **Issue prescription** linked to pharmacy stock  

---

## Slide 11 — Medical desk & stock

- **Give** from issued prescriptions (not_given → partial → given)  
- Stock adjust + **request restock / new medicine**  
- Admin **approves** → stock added; medical notified  
- Can **View detail** on symptom forms (cannot create; cannot pay)  

Closes the gap between prescribe and dispense.

---

## Slide 12 — Payments & messages

- Visit complete / medicine give → **pending payment**  
- Patient pays with simulated **UPI / card / cash**  
- Inbox notifications (toast / in-app; email/SMS mock preview)  
- Journey timeline stitches the patient’s story  
- Medical role is **excluded** from payments APIs  

---

## Slide 13 — Live demo script (8–10 min)

| # | Beat | Login | Show |
|---|------|-------|------|
| 1 | Pitch + safety | — | Disclaimer |
| 2 | Voice symptoms | patient | New interview + Speak + View detail |
| 3 | Care Agent | admin | Run → Confirm → notify + slot Book links |
| 4 | Scoreboard | admin | Rules % |
| 5 | Book prefill | patient | Book page with assigned doctor/slot |
| 6 | Visit + Rx | doctor | Messages → Briefing → Complete → Issue |
| 7 | Give + stock | medical → admin | Give; approve request |
| 8 | Pay | patient | Pending → Pay |
| 9 | Close | admin | System status green |

Or press **▶ Watch demo → Full story** (includes book step).

---

## Slide 14 — Tech highlights (MERN)

- JWT Bearer auth + role ACLs (`scopeFilters`)  
- MongoDB collections for every clinic entity  
- Gemini optional; **rules fallback** everywhere AI is used  
- Guided **▶ Watch demo** with role filtering  
- Light / Dark theme with readable contrast  
- Parity QA script: `node scripts/parity-qa.mjs` (**29/29**)  

---

## Slide 15 — Safety & trust

1. No disease diagnosis  
2. Disclaimer on AI surfaces  
3. Human confirms doctor assignment  
4. Measurable routing accuracy  
5. Works without cloud AI key  
6. Data scoped by role — no list-query escalation  

> *This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.*

---

## Slide 16 — What’s next

- Production hardening (rate limits, audit logs, real payment gateway)  
- Deeper Gemini evaluation harness  
- Multi-clinic / multi-tenant  
- Richer notification delivery (real SMS/email providers)  

---

## Slide 17 — Thank you / Q&A

**CarePilot AI** — Safe care navigation on **MERN**

Try it:

- UI: http://localhost:5180  
- Password: `Password@123`  
- Docs: `docs/CAREPILOT_MASTER_GUIDE.md` · `docs/CAREPILOT_KT_GUIDE.md`

**Questions?**

---

## Appendix A — One-page leave-behind

**CarePilot** routes patients to the right care with AI — without diagnosing disease.

**Loop:** Voice symptoms → Care Agent (human confirm + notify) → Book (prefill) → Visit → Rx → Medical Give → Pay.

**Stack:** React + Express + MongoDB + optional Gemini (rules fallback).

**Roles:** Patient · Doctor · Medical · Admin.

**Proof:** AI Lab Rules %, System status checklist, guided demos, parity QA 29/29.

---

## Appendix B — Slide → screen mapping

| Slide topic | Open in app |
|-------------|-------------|
| Voice symptoms | Patient → Tell your symptoms |
| Care Agent | Admin → Symptom forms → **View detail** → Run Care Agent |
| Scoreboard | Admin → AI scoreboard |
| Book prefill | Patient → Visits → Book (or slot-hint link) |
| Doctor desk | Doctor → My desk |
| Medical Give | Medical → Pharmacy → Give |
| Stock approve | Admin → Pharmacy → Stock requests |
| Pay | Patient → Payments |
| System status | Admin → System status |
| Guided story | ▶ Watch demo |

---

**End of presentation script.**
