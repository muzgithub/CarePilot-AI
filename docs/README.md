# CarePilot AI — Documentation

**Developed by Muzaffar Ahmed**

**Clinic flow:** Sick → Suggest → Book → Visit → (Suggest another doctor?) → Rx / scan → Medicine → Pay  
**Also:** EN/HI/TA · lab vs Rx upload (separate) · referral prior-lab ACL · symptom-grouped care PDF · invoice PDF  
**Safety:** Not a medical diagnosis.

## Client demo

| File | Use |
|------|-----|
| **[`CarePilot_Client_Demo.pptx`](./CarePilot_Client_Demo.pptx)** | Role-wise · full flow · **Developed by Muzaffar Ahmed** |
| **[`CAREPILOT_CLIENT_DEMO.md`](./CAREPILOT_CLIENT_DEMO.md)** | Click / say script |

```powershell
python scripts/generate_client_demo.py
```

## Current docs

| Document | Audience |
|----------|----------|
| [`CAREPILOT_PRODUCT_GUIDE.md`](./CAREPILOT_PRODUCT_GUIDE.md) | Complete product reference |
| [`CAREPILOT_KT_GUIDE.md`](./CAREPILOT_KT_GUIDE.md) | Engineering / APIs (incl. referrals, uploads, care PDF) |
| [`CAREPILOT_QA_GUIDE.md`](./CAREPILOT_QA_GUIDE.md) | QA checklist |
| [`CAREPILOT_SMTP_SETUP.md`](./CAREPILOT_SMTP_SETUP.md) | SMTP / email |

## Quick links

- Root [`../README.md`](../README.md)  
- UI http://localhost:5180 · API http://localhost:5000  
- Password `Password@123` · Tours `client/src/demo/tours.js`
