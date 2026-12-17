# Hosting for the final launch

Vercel is where we test. When the product is ready, it moves to a host of its own. This file says what
that host needs. It changes as the product changes: any change that affects hosting updates this file
in the same commit.

> **Decided (December 2026): the launch host runs PHP and MySQL only, not Node.js.** The server part
> will be rebuilt in PHP with MySQL. Next.js stays for the pages only, exported as plain files that any
> host can serve. Until that rebuild, the server described below is the Node.js one we test on Vercel,
> and the sections about running Node.js on the host no longer apply to the launch. This file will be
> rewritten for the PHP server as it is built.

## Where things stand

| | Today (Vercel, for testing) | At launch (the real host) |
|---|---|---|
| App | Vercel builds every push to `main` | Your chosen provider |
| Database | Neon PostgreSQL, connected in the Vercel project | PostgreSQL, MySQL or MariaDB at the same provider |
| Login codes | On the screen (test mode) | By SMS through sms.ir |
| Calls | Call room and timing only | Sound, picture and 7-day recording through our own media server |
| Files | In the database | In the database; later in object storage |

Nothing needs to move from Vercel at launch. The real host starts with its own empty database, and
turning SMS on there starts the clinic clean with the owner as its only admin. Vercel can stay as the
test copy with its own database.

Do not put real patients' data on Vercel. Vercel and Neon are US companies bound by US sanctions, so an
account used from Iran can be closed without warning.

## The host should be in Iran

- **It stays reachable.** When international internet has been cut or slowed in Iran, sites hosted
  abroad have become unreachable for people in Iran, while sites hosted inside the country stayed up.
  The app makes no request abroad while it runs: the font, the icons and the pictures are served by the
  app itself, and its only outside call is to sms.ir, which is Iranian.
- **Patient records stay in the country.** Ask a lawyer or the Medical Council whether online
  consultations need a permit and whether records must be stored in Iran. I cannot advise on that.
- **Payment in rials, support in Persian, no sanctions risk.**

## What to look for

| Need | Why |
|---|---|
| Runs a Node.js app (Node 22; at least 20.9) as a long-running program or a Docker container | The app is Next.js with its own server. Shared PHP hosting (cPanel) will not do. |
| A database in the same data centre: PostgreSQL 14 or newer, MySQL 8.0 or newer, or MariaDB 10.11 or newer | All the clinic's data and, for now, its files. The app works with any of them; tested on PostgreSQL 16, MySQL 8.0 and MariaDB 10.11. Ask for a version that still receives security updates. |
| Automatic daily database backups, restore to any moment, kept at least 30 days | Medical records. A backup only counts once a restore has been tried. |
| The app reaches the database over a private network | The database should not be open to the internet. |
| S3-compatible object storage | For call recordings, and later for patients' files. |
| A cloud server (VPS) with a public IP where UDP ports can be opened | For video calls. See [Calls](#calls-the-part-that-decides-the-host). |
| HTTPS on your own subdomain, with automatic certificates | For example `consult.daryayenoorclinic.com`. |
| Settings (environment variables) kept in the panel, not in files | The sms.ir key lives there. |
| Automatic deployment from GitHub, or from a container registry | So that a change reaches the site without anyone logging in to a server. |
| Logs and an alert when the site is down | To see what went wrong and when. |
| Clear prices for traffic, domestic and international | Video calls use most of the traffic. |
| Two-step login to the panel, and separate access for each person | Whoever controls the panel controls the records. |
| An uptime promise (SLA) of 99.9% or better, and support that answers | |

## Calls: the part that decides the host

Video calls between patient and doctor need a media server, and for Iran it has to be one we run
ourselves: foreign call services are unavailable to Iranian accounts or can be cut off. That server needs
more than the app does:

- a cloud server (VPS) with a public IPv4 address;
- UDP open on port 3478 and on a range of ports (for example 50000–60000) for sound and picture;
- TCP port 443 for a fallback relay (TURN over TLS), for mobile networks that block UDP; best on a second
  IP address or a small second server;
- a fast port (100 Mbit/s or more) and traffic priced for video.

So choose a provider that offers both: a platform for the app with managed PostgreSQL, and cloud
servers for the media server, in the same data centre. A provider that offers only one of the two
means two providers and traffic between them.

## Size to start with (one clinic)

My estimates, to be checked against real use on Vercel:

| Part | Start with | What makes it grow |
|---|---|---|
| App | 1 vCPU, 1–2 GB RAM. One copy; two copies allow updates without a pause. | Number of people using it at once |
| Database | 1–2 vCPU, 2 GB RAM, 20 GB disk that can grow | Files: a patient may keep up to 100 MB. 500 patients averaging 20 MB is about 10 GB. |
| Backups | Database size × days kept | |
| Media server (once calls are built) | 2–4 vCPU, 4 GB RAM | Calls at the same moment; recording uses most of the CPU |
| Recordings | About 100 MB per 15-minute call, kept 7 days: 20 calls a day is about 15 GB | Calls per day |
| Traffic | Roughly half a gigabyte per 15-minute video call through the server; pages and messages are small | Calls per day |

## Three ways to set it up

1. **The provider's app platform (PaaS) and a managed database, plus one cloud server for calls.** The
   provider keeps the system updated and takes the backups. Less to maintain.
2. **Everything on cloud servers we manage.** Cheaper. Updates, security patches and backups are ours.
3. **A cPanel host with Node.js and MySQL, plus one cloud server for calls.** Familiar and inexpensive.
   Works for the app and its data; see the next section for what the plan must include.

## A cPanel host with MySQL

This section assumed a cPanel plan that runs Node.js. The chosen host does not, so the server is being
rebuilt in PHP (see the note at the top). The MySQL requirements below still hold.

**What the cPanel plan must include.** Many cPanel plans are for PHP sites only. This one needs:

| Need | Why |
|---|---|
| *Setup Node.js App* in cPanel, with Node.js 22 (at least 20.9) | Plans sold as "Node.js hosting" have it. Without it the app cannot run. |
| SSH access (Terminal) | To start the app, read its logs and run the database setup. |
| At least 1 GB of memory for the account, better 2 GB | The app uses a few hundred MB. Building it needs more, so it is built on GitHub and the finished build is uploaded. |
| MySQL 8.0 or newer, or MariaDB 10.11 or newer, InnoDB tables | Tested on both. |
| `max_allowed_packet` of 16 MB or more (phpMyAdmin → Variables) | The database refuses anything larger in one piece. The clinic's data is saved as one document, which must stay under it. |
| Disk space for the files | Files are kept in the database, so they count against the account's quota. See the sizes above. |
| 20 or more "entry processes" (requests at the same moment) | Every open page asks the server every five seconds whether anything changed. |
| Daily automatic backups of files and databases, kept 30 days | Usually JetBackup. Try one restore before launch. |
| AutoSSL (Let's Encrypt) for the subdomain | HTTPS. |
| Cron jobs | One, every minute: call `https://<the app's address>/api/sweep/` (for example `curl -s https://consult.example.com/api/sweep/ > /dev/null`). It sends the apology to a patient nobody has taken on within 30 minutes, even when nobody has the app open. Without it the server still does this, but only while someone uses the app. |

**What cPanel cannot do: calls.** A shared cPanel account cannot run the media server or open UDP ports.
Calls will need a small cloud server (VPS) beside it, or an Iranian meeting service with an API (Skyroom,
for example), whichever fits when calls are built. Choosing cPanel now does not block either.

**What only the real host can show.** Three things depend on the host's own setup and can only be
checked there:

- that the app sees each visitor's own address (the limits on login codes count per address; if every
  request seems to come from the same address, the limit would apply to everyone together);
- that the host's firewall (ModSecurity) does not refuse requests with Persian text or file pieces. If
  it does, the host can switch off the offending rule for the app's subdomain;
- how quickly the app wakes up after a quiet period. cPanel stops idle apps; the first visit afterwards
  takes a few seconds. Nothing is lost: everything is in the database.

So **buy the host early** and put a test copy on a test subdomain (`test.daryayenoorclinic.com`, say)
while we keep testing features on Vercel. Problems with the host then surface months before launch,
not on launch day.

## For whoever sets up the server

**Build and start.** `npm ci`, `npm run build`, `npm start`. The app listens on the port in `PORT`
(3000 if unset). I will add a Dockerfile once the provider is chosen, built by GitHub Actions, so the
host does not need to download anything from abroad (Docker Hub refuses Iranian addresses, and npm can
be slow).

**Settings.**

| Variable | |
|---|---|
| `DATABASE_URL` | The database's address. PostgreSQL: `postgres://user:password@host:5432/name`; if the provider's database uses its own certificate, put its CA file on the server and add `?sslmode=verify-full&sslrootcert=/path/to/ca.crt`, or connect over the private network. MySQL or MariaDB: `mysql://user:password@localhost:3306/name` (on cPanel the user and database names start with the account name, such as `account_clinic`; if only a socket is open, add `?socketPath=/var/lib/mysql/mysql.sock`). A MySQL or MariaDB database on another machine must be reached over an encrypted connection; I will set that up with the provider's details. A password with symbols such as `@`, `:` or `/` must be written URL-encoded (`@` becomes `%40`). |
| `SMSIR_TEMPLATE_CLAIMED`, `…_UNLOCKED`, `…_BOOKED_PATIENT`, `…_BOOKED_DOCTOR`, `…_RESULT`, `…_LATE`, `…_QUEUE`, `…_NEW_PATIENT`, `…_REFERRAL`, `…_SURVEY` | The sms.ir template numbers of the clinic's other text messages; the texts to register are in the README, "Text messages", and on the admin's SMS page. A message without its number is not sent. |
| `SMSIR_API_KEY`, `SMSIR_TEMPLATE_ID`, `ADMIN_MOBILE` | SMS login; see the README, "Deploying". Setting all three erases test data and starts the clinic clean. `ADMIN_MOBILE` holds the admins' mobile numbers, separated by commas; each is always an admin. |
| `SMSIR_CODE_PARAM` | Only if the sms.ir template's parameter is not `CODE`. |
| `NEXT_PUBLIC_BASE_PATH` | Only if the app is served under a sub-path (`/consult`) instead of a subdomain. Must be set before the build. |

**In front of the app (nginx names; other proxies have the same settings).** Each of these breaks
something real when it is missing:

| Setting | If it is missing |
|---|---|
| `proxy_set_header Host $host;` | Every change is refused as coming from another site. |
| `proxy_set_header X-Forwarded-Proto $scheme;` | The login cookie is not marked as HTTPS-only. |
| `proxy_set_header X-Forwarded-For $remote_addr;` (replace, do not append) | With `$proxy_add_x_forwarded_for` a visitor can fake their address and get round the limits on login codes. Behind a CDN, first restore the visitor's address from the CDN's header (nginx `real_ip` with the CDN's address ranges). |
| `client_max_body_size 5m;` | Files go up in 2 MB pieces. nginx's default of 1 MB breaks every file larger than 1 MB. |
| A CDN, if any, never caches `/api/` | The app's replies already forbid caching, but a CDN rule that caches everything could show one person's data to another. |

**Serving the pages fast.** Turn on gzip or Brotli compression and HTTP/2. Files under `/_next/static/`
and the font have names that change whenever they change, so they can be cached for a year
(`Cache-Control: public, max-age=31536000, immutable`); the pages themselves (`.html`) and `/api/` must
not be cached. Every page asks two things as soon as it starts loading: `/api/mode/` and, through
`/api/rpc/`, who is signed in. The PHP server must answer both the same way the current one does.

**For the PHP rebuild.** Text messages are queued with each change (`sms` in the clinic's data) and
sent just after it is saved; the PHP server needs the same: queue them in the same transaction as the
change, send them after answering (or from the cron job), and record each one as sent, failed or
skipped. The cron job above is then also what sends any message still waiting.

**Outgoing connections.** Only HTTPS to `api.sms.ir`.

**Clock.** The app keeps clinic time as Iran time (UTC+3:30) by itself, so the server's time zone does
not matter. Its clock must be correct (NTP): login codes, appointments and the call room's opening window
depend on it.

**More than one copy.** Several copies of the app can run against the same database (tested with two,
on PostgreSQL and on MariaDB). Keeping the data in a folder (`DATA_DIR`) is for a developer's machine only: one copy, no
backups.

## Before launch

- The subdomain, and access to the DNS of `daryayenoorclinic.com`.
- A production sms.ir key and an approved verification template.
- Who may log in to the hosting panel, each with two-step login.
- One backup restored, as a trial, before real patients sign up.
- The permit and record-keeping question above, answered.

## What I will prepare once you choose a provider

- A Dockerfile, or the provider's own configuration file (on cPanel: the start file for *Setup Node.js
  App*), and a GitHub Actions workflow that builds the app and deploys it.
- The proxy configuration, if we manage the server ourselves.
- The media server and the relay for calls, when calls are built.
- Moving files to object storage, when the data is split into tables.

## Questions to ask a provider

<div dir="rtl">

۱. سرورها در کدام شهر و مرکز داده هستند؟ در زمان قطعی یا اختلال اینترنت بین‌الملل، سرویس از داخل ایران در دسترس می‌ماند؟

۲. آیا می‌توان یک برنامهٔ Next.js را با Node.js نسخهٔ ۲۲ به‌صورت دائمی یا در قالب Docker اجرا کرد؟

۳. آیا PostgreSQL مدیریت‌شده (نسخهٔ ۱۴ یا بالاتر) دارید؟ پشتیبان‌گیری خودکار روزانه و بازگردانی به یک لحظهٔ مشخص دارد؟ پشتیبان‌ها چند روز نگه داشته می‌شوند؟

۴. آیا برنامه از راه شبکهٔ خصوصی به پایگاه داده وصل می‌شود؟

۵. آیا فضای ذخیره‌سازی سازگار با S3 (Object Storage) دارید؟

۶. آیا سرور ابری با IP عمومی دارید که بتوان روی آن پورت ۳۴۷۸ و بازهٔ پورت‌های UDP (مثلاً ۵۰۰۰۰ تا ۶۰۰۰۰) را برای تماس تصویری باز کرد؟

۷. ترافیک داخلی و بین‌الملل چگونه حساب می‌شود و هر گیگابایت چقدر هزینه دارد؟

۸. گواهی HTTPS برای زیردامنهٔ خودمان خودکار صادر و تمدید می‌شود؟

۹. آیا استقرار خودکار از GitHub یا از یک Container Registry ممکن است؟

۱۰. آیا لاگ برنامه و هشدار قطعی سرویس در دسترس است؟

۱۱. تعهد دسترس‌پذیری (SLA) چند درصد است و پشتیبانی فنی در چه ساعت‌هایی پاسخ می‌دهد؟

۱۲. آیا ورود به پنل با تأیید دومرحله‌ای ممکن است و می‌توان برای هر نفر دسترسی جداگانه تعریف کرد؟

</div>

For a cPanel host, also:

<div dir="rtl">

۱. آیا بخش Setup Node.js App در cPanel فعال است و Node.js نسخهٔ ۲۲ را دارد؟

۲. دسترسی SSH دارید؟

۳. حافظهٔ (RAM) هر حساب و تعداد پردازش هم‌زمان (Entry Processes) چقدر است؟

۴. نسخهٔ MySQL یا MariaDB چیست و مقدار max_allowed_packet چقدر است؟

۵. از فایل‌ها و پایگاه داده هر چند وقت یک‌بار پشتیبان گرفته می‌شود و پشتیبان‌ها چند روز نگه داشته می‌شوند؟

۶. اگر فایروال (ModSecurity) درخواستی از برنامهٔ ما را رد کند، می‌توانید آن قانون را برای زیردامنهٔ ما غیرفعال کنید؟

</div>
