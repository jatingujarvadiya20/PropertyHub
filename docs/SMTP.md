# SMTP setup

PropertyHub sends email verification links and password-reset OTP codes through SMTP. The server reads its SMTP configuration from `server/.env`.

## 1. Configure `server/.env`

Start from `server/.env.example`. The relevant variables are:

| Variable | Meaning | Example |
| --- | --- | --- |
| `SMTP_HOST` | SMTP server hostname | `smtp.gmail.com` |
| `SMTP_PORT` | SMTP port | `587` |
| `SMTP_SECURE` | `true` only for implicit TLS on port `465`; use `false` for `587` (STARTTLS) | `false` |
| `SMTP_AUTH` | Set `false` for an unauthenticated local relay | `true` |
| `SMTP_USER` | SMTP username / email address | `you@gmail.com` |
| `SMTP_PASS` | SMTP password or app password | `abcdefghijklmnop` |
| `EMAIL_FROM` | Sender shown on emails | `PropertyHub <you@gmail.com>` |
| `CLIENT_URL` | Frontend origin used in email links | `http://localhost:5173` |

Leave `SMTP_HOST` empty to keep the development behavior: emails are logged on the server and the reset page shows a **Development email preview** link.

## 2. Common providers

### Gmail
1. Turn on 2-factor authentication.
2. Open **Google Account → Security → App passwords**.
3. Create an app password for **Mail**.
4. Use the 16-character app password as `SMTP_PASS` — not your normal Gmail password.

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-address@gmail.com
SMTP_PASS=your-16-character-app-password
EMAIL_FROM=PropertyHub <your-address@gmail.com>
```

### Outlook / Microsoft 365

```env
SMTP_HOST=smtp.office365.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-address@outlook.com
SMTP_PASS=your-password
```

### Port 465
If your provider uses implicit TLS on port 465:

```env
SMTP_PORT=465
SMTP_SECURE=true
```

### Local relay (MailHog etc.)

```env
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_AUTH=false
EMAIL_FROM=PropertyHub <no-reply@localhost>
```

## 3. Restart the server

```bash
npm --prefix server run dev
```

Restarting is required because the SMTP transporter is created when the server starts.

## 4. Test it

1. Open `http://localhost:5173/forgot-password`.
2. Enter a registered email address.
3. Check the inbox (and spam folder) for the 6-digit code.
4. Enter and verify the code on the next page.
5. Choose a new password and sign in.

Codes expire after **10 minutes** and allow at most **5 incorrect attempts**. If SMTP delivery fails, the server logs the error and the API still returns the generic success response so account existence is not revealed. Check the server logs in development if you need to inspect the message.
