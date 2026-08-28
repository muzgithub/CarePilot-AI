# CarePilot — Email / SMTP setup

**Developed by Muzaffar Ahmed**

Admin inbox (alerts + default From): **muzafarahmed840@gmail.com**

## Enable real Gmail delivery

1. Open [Google App Passwords](https://myaccount.google.com/apppasswords) (2FA must be on).
2. Create an app password for “Mail”.
3. In `server/.env` set:

```env
ADMIN_EMAIL=muzafarahmed840@gmail.com
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=muzafarahmed840@gmail.com
SMTP_PASS=your-16-char-app-password
SMTP_FROM=CarePilot <muzafarahmed840@gmail.com>
```

4. Restart the API (`npm run dev` in `server/`).

If `SMTP_PASS` is empty, CarePilot runs in **safe mock mode**: emails are logged in the server console and notifications still appear in the **header bell** + Messages inbox.

## What sends email

| Event | In-app bell | Email |
|-------|-------------|-------|
| New account verification | Yes | Yes |
| Forgot / reset password | Yes | Yes |
| Visit booked | Yes | Yes |
| Doctor assigned | Yes | Yes |
| Payment pending / paid | Yes | Yes |
| Admin care reminder | Yes | Yes |
| Admin payment reminder | Yes | Yes |
| Admin alerts (also to ADMIN_EMAIL) | Yes | Yes |

## Demo logins after seed

Password: `Password@123`

- Admin (your Gmail): `muzafarahmed840@gmail.com`
- Demo Admin: `admin@carepilot.local`
- Patient / Doctor / Medical: `*@carepilot.local`
