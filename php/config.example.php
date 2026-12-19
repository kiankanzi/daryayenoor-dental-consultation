<?php
// The clinic server's settings. Copy this file to clinic-config.php in the folder ABOVE public_html
// (on cPanel: your home folder, next to public_html, not inside it), fill it in, and keep it private.
// Never put this file, or the sms.ir key, in the code repository.

return [
    // The MySQL database made in cPanel → "MySQL Databases". cPanel puts the account name in front of
    // both names, for example "clinicuser_app" and "clinicuser_dbuser".
    'DB_HOST' => 'localhost',
    'DB_PORT' => '3306',
    'DB_NAME' => '',
    'DB_USER' => '',
    'DB_PASSWORD' => '',
    // Only if the host gives a socket instead of a host name, for example '/var/lib/mysql/mysql.sock'.
    'DB_SOCKET' => '',

    // The admins' mobile numbers, separated by commas. Each one is always an admin.
    'ADMIN_MOBILE' => '',

    // SMS through sms.ir. Until SMSIR_API_KEY, SMSIR_TEMPLATE_ID and ADMIN_MOBILE are all set, login
    // codes are shown on the screen (for trying the app out). Setting them starts the clinic's real
    // data: everything entered before is erased, once.
    'SMSIR_API_KEY' => '',
    'SMSIR_TEMPLATE_ID' => '',       // the login code's template
    'SMSIR_CODE_PARAM' => 'CODE',    // the name of the code's parameter in that template

    // The template of each of the clinic's other messages; one left empty is not sent. Their texts
    // are on the admin's page Settings → SMS, and in the README.
    'SMSIR_TEMPLATE_CLAIMED' => '',
    'SMSIR_TEMPLATE_UNLOCKED' => '',
    'SMSIR_TEMPLATE_BOOKED_PATIENT' => '',
    'SMSIR_TEMPLATE_BOOKED_DOCTOR' => '',
    'SMSIR_TEMPLATE_REMINDER_PATIENT' => '',
    'SMSIR_TEMPLATE_REMINDER_DOCTOR' => '',
    'SMSIR_TEMPLATE_RESULT' => '',
    'SMSIR_TEMPLATE_LATE' => '',
    'SMSIR_TEMPLATE_QUEUE' => '',
    'SMSIR_TEMPLATE_NEW_PATIENT' => '',
    'SMSIR_TEMPLATE_REFERRAL' => '',
    'SMSIR_TEMPLATE_SURVEY' => '',

    // Only behind a proxy or CDN that says who is asking (X-Forwarded-For). Leave false on a plain host.
    'TRUST_PROXY' => false,
];
