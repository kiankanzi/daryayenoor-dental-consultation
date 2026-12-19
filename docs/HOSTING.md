# Hosting for the final launch

Vercel is where we test. When the product is ready, it moves to a host of its own. This file says what
that host needs. It changes as the product changes: any change that affects hosting updates this file
in the same commit.

> **Decided (December 2026): the launch host runs PHP and MySQL only, not Node.js.** The server is now
> written twice, with the same rules and the same tables: in Node.js for Vercel, where we test, and in
> PHP for the launch host. The pages are the same Next.js pages, exported as plain files. Every test runs
> against both (see the README, "Tests").

## Where things stand

| | Today (Vercel, for testing) | At launch (the real host) |
|---|---|---|
| App | Vercel builds every push to `main` (Node.js server) | GitHub builds a package from every push to `main`; it is downloaded and uploaded to the host (PHP server) |
| Database | Neon PostgreSQL, connected in the Vercel project | MySQL 8.0 or newer (or MariaDB 10.11 or newer) on the same host |
| Login codes | On the screen (test mode) | By SMS through sms.ir |
| Calls | Phone calls: the doctor rings the patient's mobile, nothing to host. Video: call room and timing only, switched off | Sound, picture and 7-day recording for video, through our own media server |
| Files | In the database | In the database; later in object storage |

Nothing needs to move from Vercel at launch. The real host starts with its own empty database, and
turning SMS on there starts the clinic clean with the owners as its only admins. Vercel can stay as the
test copy with its own database.

Do not put real patients' data on Vercel. Vercel and Neon are US companies bound by US sanctions, so an
account used from Iran can be closed without warning.

### The copy on daiio.ir (Limoo Host, cPanel)

Installed on 2026-12-19, from commit 4daae4e, at the top of the domain: https://daiio.ir. It will move to
a subdomain of `daryayenoorclinic.com` later.

| | |
|---|---|
| Site folder | `/home/daiioir/public_html` (the package's `public_html`), PHP 8.3 (ea-php83, PHP-FPM) |
| Database | MariaDB 11.4, database and user both `daiioir_clinic` |
| Settings | `/home/daiioir/clinic-config.php` (mode 0600, outside the site folder): the database login, the three admin numbers, and the sms.ir key and template numbers (entered by the clinic in File Manager, never in the repository). |
| SMS | Live since 2026-12-19: login codes arrive by text, from this host in Finland, so sms.ir accepts its address. The try-out data was erased when SMS was switched on. |
| Cron | Every minute: `curl -s https://daiio.ir/api/sweep/ > /dev/null 2>&1` |
| Checked | `/api/mode/` answers `{"server":true,"codeOnScreen":false}`; `/api/_lib/` and the settings file are refused; an admin signs in with a code sent by SMS. |

Updating it is the same as step 3 below: upload the new zip to `/home/daiioir`, extract it there (it
overwrites `public_html`), and delete the zip. `clinic-config.php` is not in the zip, so it stays.

## The host should be in Iran

- **It stays reachable.** When international internet has been cut or slowed in Iran, sites hosted
  abroad have become unreachable for people in Iran, while sites hosted inside the country stayed up.
  The app makes no request abroad while it runs: the font, the icons and the pictures are served by the
  app itself, and its only outside call is to sms.ir, which is Iranian.
- **Patient records stay in the country.** Ask a lawyer or the Medical Council whether online
  consultations need a permit and whether records must be stored in Iran. I cannot advise on that.
- **Payment in rials, support in Persian, no sanctions risk.**

## What the host must offer

A shared cPanel (or DirectAdmin, or Plesk) plan is enough for the app and its data. Ask for:

| Need | Why |
|---|---|
| PHP 8.1 or newer (8.3 is tested), with the extensions `pdo_mysql`, `curl`, `mbstring` and `json`; `intl` is welcome | `pdo_mysql` reaches the database, `curl` sends the text messages. With `intl`, lists of names are sorted the Persian way; without it they are sorted by character code, which is nearly the same. All five are on by default on most hosts (cPanel: *Select PHP Version*). |
| Apache or LiteSpeed that reads `.htaccess` files | The package's `.htaccess` sends visitors to https, keeps the server's code and settings from being downloaded, and sets caching. nginx-only hosts need the same rules written for nginx; I can supply them. |
| MySQL 8.0 or newer, or MariaDB 10.11 or newer, InnoDB tables | All the clinic's data and its files. The PHP server is tested on MySQL 8.0; the same tables were tested on MariaDB 10.11 with the Node.js server. |
| `max_allowed_packet` of 16 MB or more (phpMyAdmin → Variables) | The clinic's data is saved as one document, which must stay under it. |
| PHP's `post_max_size` 8 MB or more and `memory_limit` 128 MB or more (the usual defaults) | Files go up in 2 MB pieces. |
| Disk space for the files | Files are kept in the database, so they count against the account's quota. See the sizes below. |
| 20 or more "entry processes" (requests at the same moment) | Every open page asks the server every five seconds whether anything changed. |
| Daily automatic backups of files and databases, kept 30 days or more, with restore to a chosen day | Medical records. Usually JetBackup. A backup only counts once a restore has been tried. |
| AutoSSL (Let's Encrypt) for the subdomain | HTTPS. |
| Cron jobs | One, every minute; see [Putting it on the host](#putting-it-on-the-host). |
| Outgoing HTTPS to `api.sms.ir` | Text messages. Some hosts block outgoing connections until asked. |
| Two-step login to the panel, and separate access for each person | Whoever controls the panel controls the records. |
| Clear prices for traffic, an uptime promise (SLA) of 99.9% or better, and support that answers | |

The server's own clock must be right (NTP, which hosts keep): login codes, appointments and the call
room's opening window depend on it. Its time zone does not matter: the app keeps Iran time (UTC+3:30)
by itself.

## Calls: a small cloud server beside the plan

For now calls are phone calls (the doctor rings the patient's mobile) and video calls are switched
off, so none of this is needed at launch. Video calls between patient and doctor need a media server, and for Iran it has to be one we run
ourselves: foreign call services are unavailable to Iranian accounts or can be cut off. That server needs
more than the app does:

- a cloud server (VPS) with a public IPv4 address;
- UDP open on port 3478 and on a range of ports (for example 50000–60000) for sound and picture;
- TCP port 443 for a fallback relay (TURN over TLS), for mobile networks that block UDP; best on a second
  IP address or a small second server;
- a fast port (100 Mbit/s or more) and traffic priced for video.

A shared PHP plan cannot run it or open UDP ports, so calls will need a small cloud server (VPS) beside
the plan, or an Iranian meeting service with an API (Skyroom, for example), whichever fits when calls
are built. A provider that sells both shared hosting and cloud servers keeps it to one bill. Choosing a
PHP plan now does not block either.

## Size to start with (one clinic)

My estimates, to be checked against real use:

| Part | Start with | What makes it grow |
|---|---|---|
| App (PHP) | A shared plan's usual share: 1 vCPU, 1 GB RAM, 20 entry processes | Number of people using it at once |
| Database | 20 GB of disk that can grow | Files: a patient may keep up to 100 MB. 500 patients averaging 20 MB is about 10 GB. |
| Backups | Database size × days kept | |
| Media server (once calls are built) | 2–4 vCPU, 4 GB RAM | Calls at the same moment; recording uses most of the CPU |
| Recordings | About 100 MB per 15-minute call, kept 7 days: 20 calls a day is about 15 GB | Calls per day |
| Traffic | Roughly half a gigabyte per 15-minute video call through the server; pages and messages are small | Calls per day |

## Putting it on the host

**1. Download the package.** GitHub builds it from every change to `main`, checks it against a real
MySQL database, and publishes it at one address that always holds the newest version:

<https://github.com/kiankanzi/daryayenoor-dental-consultation/releases/download/php-package/daryayenoor-site.zip>

(It is also on the repository's page under *Releases → Package for the PHP host*, which says which
change it was built from. If the newest change is missing, the build failed: *Actions → PHP host
package* shows why, and the previous package stays in place.) `BUILD.txt` in the zip says when and from
which commit it was built.

To build it yourself instead, on a computer with Node.js 22 (not on the host): `npm ci`, then
`npm run build:php`, which writes the same into `dist/`.

The zip holds:

| In the package | What it is |
|---|---|
| `index.html`, `login/`, `doctor/`, `_next/`… | The pages, as plain files |
| `api/` | The PHP server. `api/_lib` holds its code and is never served. |
| `.htaccess` | https, security headers, caching, the 404 page |
| `clinic-config.example.php` (beside `public_html`, not in it) | The settings file to fill in |
| `BUILD.txt` (beside `public_html`) | When and from which change the package was built |

The package is made for a subdomain (`consult.daryayenoorclinic.com`) or the top of a domain. To serve
the app under a sub-path (`daryayenoorclinic.com/consult`) instead, build it yourself with
`NEXT_PUBLIC_BASE_PATH=/consult npm run build:php` and upload into that folder.

**2. Create the database.** In cPanel → *MySQL Databases*: a database (say `account_clinic`), a user
with a long password, and the user added to the database with *All Privileges*. The app creates its
tables itself on the first visit.

**3. Upload.** Upload the zip to the subdomain's folder (cPanel → *File Manager*) and extract it there,
then move the contents of `public_html` from the zip into the subdomain's folder itself. Replacing a
version later is the same: delete the old files except the settings file, upload, extract.

**4. The settings file.** Fill in `clinic-config.example.php` and save it as `clinic-config.php` **one
folder above** the site's folder (for a site in `/home/account/public_html`, that is
`/home/account/clinic-config.php`). It is then never reachable from the web. If the host keeps a
subdomain's folder elsewhere, set the environment variable `CLINIC_CONFIG` to the file's full path, or
put the file in `api/_lib/config.php` (that folder is closed to visitors too).

| Setting | |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | As cPanel shows them (`localhost`, `3306`, `account_clinic`…). If only a socket is open, `DB_SOCKET` (for example `/var/lib/mysql/mysql.sock`). Or one line, `DATABASE_URL` = `mysql://user:password@localhost:3306/name`. |
| `ADMIN_MOBILE` | The admins' mobile numbers, separated by commas. Each is always an admin. |
| `SMSIR_API_KEY`, `SMSIR_TEMPLATE_ID` | SMS login. Setting these with `ADMIN_MOBILE` erases the test data and starts the clinic clean. Until then codes are shown on the screen, so put real patients on the site only after this. |
| `SMSIR_CODE_PARAM` | Only if the login template's parameter is not `CODE`. |
| `SMSIR_TEMPLATE_CLAIMED`, `…_UNLOCKED`, `…_BOOKED_PATIENT`, `…_BOOKED_DOCTOR`, `…_REMINDER_PATIENT`, `…_REMINDER_DOCTOR`, `…_RESULT`, `…_LATE`, `…_QUEUE`, `…_NEW_PATIENT`, `…_REFERRAL`, `…_SURVEY` | The sms.ir template numbers of the clinic's other messages; the texts to register are in the README, "Text messages", and on the admin's SMS page. A message without its number is not sent. |
| `TRUST_PROXY` | `1` only behind a CDN or proxy (ArvanCloud, Cloudflare) that sets `X-Forwarded-For`. The limits on login codes count per visitor's address; without it, behind a CDN every request seems to come from the CDN. Never set it without one: a visitor could then fake their address. |
| `SWEEP_EVERY_SECONDS` | How often a request checks for what time has made due (default 60). Leave it. |

**5. The cron job.** cPanel → *Cron Jobs*, every minute:

```bash
curl -s https://consult.daryayenoorclinic.com/api/sweep/ > /dev/null
```

It sends the apology to a patient nobody has taken on within 30 minutes, the reminders an hour before
each call, and any text message still waiting, even when nobody has the app open. Without it the server still does this, but only while
someone uses the app.

**6. Check.** `https://<the address>/api/mode/` answers `{"server":true,…}`. The login page asks for a
mobile number. `https://<the address>/api/_lib/settings.php` and `/clinic-config.php` must **not**
open (403 or 404).

**What only the real host can show.** Three things depend on the host's own setup and can only be
checked there:

- that the server sees each visitor's own address (see `TRUST_PROXY`);
- that the host's firewall (ModSecurity) does not refuse requests with Persian text or file pieces. If
  it does, the host can switch off the offending rule for the app's subdomain;
- that the answers are not held back: the server answers first and sends text messages just after,
  which works on PHP-FPM and LiteSpeed. Elsewhere it still works, a little slower.

So **buy the host early** and put a test copy on a test subdomain (`test.daryayenoorclinic.com`, say)
while we keep testing features on Vercel. Problems with the host then surface months before launch,
not on launch day.

## How the two servers relate

They are the same server twice. The rules (`src/lib/core.ts`) were ported line by line to PHP
(`php/api/_lib/actions.php` and `rules.php`), and both keep the clinic's data in the same MySQL tables
(`app_state`, `app_sessions`, `app_rate`, `app_uploads`, `app_file_chunks`), so a database can move
from one to the other. The fixed lists (teeth, treatments, message templates) are written once, in
TypeScript, and copied for PHP by the build (`api/_lib/data.json`). A change to the rules has to be made
in both; the tests, run against both, catch one that is not.

## Before launch

- The subdomain, and access to the DNS of `daryayenoorclinic.com`.
- A production sms.ir key and an approved verification template.
- Who may log in to the hosting panel, each with two-step login.
- One backup restored, as a trial, before real patients sign up.
- The permit and record-keeping question above, answered.

## What I will prepare once you choose a provider

- The nginx rules, if the host does not read `.htaccess` files.
- The media server and the relay for calls, when calls are built.
- Moving files to object storage, if the database grows too large for the plan.

## Questions to ask a provider

<div dir="rtl">

۱. سرورها در کدام شهر و مرکز داده هستند؟ در زمان قطعی یا اختلال اینترنت بین‌الملل، سرویس از داخل ایران در دسترس می‌ماند؟

۲. نسخهٔ PHP چیست (۸٫۱ یا بالاتر)؟ افزونه‌های pdo_mysql، curl، mbstring و intl فعال هستند؟

۳. وب‌سرور Apache یا LiteSpeed است و فایل‌های ‎.htaccess‎ را می‌خواند؟

۴. نسخهٔ MySQL یا MariaDB چیست و مقدار max_allowed_packet چقدر است؟

۵. حافظهٔ (RAM) هر حساب و تعداد پردازش هم‌زمان (Entry Processes) چقدر است؟

۶. از فایل‌ها و پایگاه داده هر چند وقت یک‌بار پشتیبان گرفته می‌شود، پشتیبان‌ها چند روز نگه داشته می‌شوند و بازگردانی به یک روز مشخص ممکن است؟

۷. Cron Job با فاصلهٔ هر یک دقیقه ممکن است؟

۸. برنامه می‌تواند به api.sms.ir درخواست HTTPS بفرستد؟

۹. گواهی HTTPS برای زیردامنهٔ خودمان خودکار صادر و تمدید می‌شود؟

۱۰. اگر فایروال (ModSecurity) درخواستی از برنامهٔ ما را رد کند، می‌توانید آن قانون را برای زیردامنهٔ ما غیرفعال کنید؟

۱۱. تعهد دسترس‌پذیری (SLA) چند درصد است و پشتیبانی فنی در چه ساعت‌هایی پاسخ می‌دهد؟

۱۲. آیا ورود به پنل با تأیید دومرحله‌ای ممکن است و می‌توان برای هر نفر دسترسی جداگانه تعریف کرد؟

</div>

For calls, later (a cloud server beside the plan):

<div dir="rtl">

۱. آیا سرور ابری با IP عمومی دارید که بتوان روی آن پورت ۳۴۷۸ و بازهٔ پورت‌های UDP (مثلاً ۵۰۰۰۰ تا ۶۰۰۰۰) را برای تماس تصویری باز کرد؟

۲. ترافیک داخلی و بین‌الملل چگونه حساب می‌شود و هر گیگابایت چقدر هزینه دارد؟

</div>
