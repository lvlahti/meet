# Meet Preview

نسخه آزمایشی پنل مدیریت و دموی کلاس. برای نصب روی لینوکس به Git، Docker و Docker Compose نسخه ۲ با پشتیبانی از --wait نیاز دارید. دامنه را به سرور وصل کنید و پورت‌های ۸۰ و ۴۴۳ را برای Caddy آزاد بگذارید.

~~~sh
git clone --depth 1 --single-branch -b meet-preview https://github.com/lvlahti/meet.git
cd meet/portal
sh deploy.sh meet.lvlahti.ir
~~~

رمز اولیه مدیر یک بار در ترمینال چاپ می‌شود. آن را در مدیر رمز نگه دارید. پنل در /admin و پیش‌نمایش مستقل با داده نمونه در /demo#class است. دمو وضعیت را فقط در مرورگر ذخیره می‌کند. هیچ رمز واقعی در دمو وارد نکنید. تماس زنده تا پیکربندی جداگانه Jitsi فعال نیست.

برای به‌روزرسانی از همان پوشه portal اجرا کنید.

~~~sh
git pull --ff-only
sh deploy.sh
~~~

قبل از جایگزینی سرویس فعال، اسکریپت یک نسخه SQLite در backups می‌سازد. این پوشه را خصوصی نگه دارید و نسخه‌ای خارج از سرور نگه دارید. نام پوشه پروژه و volume را ثابت نگه دارید. از docker compose down -v استفاده نکنید. برای تست خودکار با Node 24 دستور node test.mjs را اجرا کنید.

## اجرای محلی

در PowerShell داخل پوشه پروژه اجرا کنید.

~~~powershell
.\Start-Meet.ps1
~~~

نشانی http://localhost:3100/admin را باز کنید. رمز مدیر فقط برای ساخت اولیه لازم است. حساب کاربران مختص هر کلاس است. یک میزبان بسازید و لینک کلاس را در پنجره خصوصی آزمایش کنید. برای آزمون خودکار از node test.mjs استفاده کنید.

## نصب روی یک سرور لینوکس با Docker Compose

۱. رکوردهای DNS برای meet.lvlahti.ir و video.lvlahti.ir را به سرور وصل کنید. برای Caddy پورت‌های TCP 80 و 443 و برای JVB پورت UDP 10000 را آماده کنید. اگر از قبل پراکسی دارید، سرویس proxy را حذف و مسیرها را در پراکسی موجود تعریف کنید. پورت پنل و پایگاه داده را عمومی نکنید.

۲. در پوشه پروژه فایل تنظیمات را ایجاد کنید.

~~~sh
cp .env.example .env
chmod 600 .env
nano .env
~~~

یک رمز تصادفی طولانی برای ADMIN_PASSWORD بگذارید. مقدار ORIGIN باید دقیقاً مبدا عمومی پنل و بدون اسلش انتهایی باشد. مقدار SITE_HOST را هم با دامنه هماهنگ کنید. برای تست پنل بدون تماس، JITSI_DOMAIN را خالی بگذارید.

~~~sh
docker compose up -d --build
docker compose logs portal
~~~

پس از اولین اجرا مقدار ADMIN_PASSWORD را خالی کنید و docker compose up -d را تکرار کنید. رمز هش‌شده در volume مربوط به classes باقی می‌ماند. برای تغییر رمز، مقدار تازه را در فایل قرار دهید و پس از اجرای دستورات زیر دوباره آن را خالی کنید و سرویس را بازسازی کنید.

~~~sh
docker compose stop portal
docker compose run --rm portal node server.mjs --reset
docker compose up -d
~~~

برای پشتیبان‌گیری در زمان توقف portal از volume کلاس‌ها نسخه بگیرید. دستور down با گزینه حذف volume داده‌ها را پاک می‌کند.

## اتصال به Jitsi

این Compose فقط پنل و پراکسی را نصب می‌کند. برای سرویس تماس از نسخه پایدار docker-jitsi-meet و راهنمای رسمی استفاده کنید.

https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-docker/

در پروژه Jitsi رمزهای داخلی را طبق راهنما تولید کنید. PUBLIC_URL را روی https://video.lvlahti.ir قرار دهید. JVB_ADVERTISE_IPS باید آدرس عمومی سرور رسانه باشد. برای پایان دادن به TLS در Caddy از DISABLE_HTTPS=1 و ENABLE_HTTP_REDIRECT=0 و ENABLE_LETSENCRYPT=0 استفاده کنید. نگاشت پورت‌های وب Jitsi به میزبان را حذف کنید یا فقط به loopback و پورت‌های آزاد متصل کنید. سرویس web را با نام مستعار jitsi-web به شبکه مشترک پراکسی متصل کنید. برای مثال یک شبکه خارجی بسازید.

~~~sh
docker network create meet-video
~~~

برای تماس واقعی، در Caddyfile یک بلوک جدا برای video.lvlahti.ir با دستور reverse_proxy jitsi-web:80 اضافه کنید. در فایل compose هر دو پروژه این تعریف را به networks سطح اصلی اضافه کنید. شبکه‌های فعلی را حفظ کنید.

~~~yaml
networks:
  video:
    external: true
    name: meet-video
~~~

در سرویس proxy پنل، networks را برابر [default, video] بگذارید. در سرویس web جیتسی کنار شبکه موجود این ورودی را اضافه کنید.

~~~yaml
      video:
        aliases: [jitsi-web]
~~~

در محیط Jitsi احراز هویت را با تنظیمات زیر فعال کنید. کلید تصادفی مشترک حداقل ۳۲ بایت باشد. ورود مهمان در پنل هم توکن محدود به همان کلاس می‌گیرد.

~~~ini
ENABLE_AUTH=1
AUTH_TYPE=jwt
ENABLE_GUESTS=0
JWT_ALLOW_EMPTY=0
JWT_APP_ID=meet
JWT_ACCEPTED_ISSUERS=meet
JWT_ACCEPTED_AUDIENCES=jitsi
~~~

در هر دو پروژه JWT_APP_SECRET یکسان تنظیم کنید. در پنل JITSI_DOMAIN=video.lvlahti.ir و JWT_SUB برابر دامنه مجازی XMPP متناظر با توکن در Prosody باشد. اگر خالی بماند از دامنه ویدیو استفاده می‌شود. هر دو پروژه را دوباره بالا بیاورید.

## قبل از استفاده واقعی

- پنل نقش میزبان را در context.user.moderator می‌فرستد. برای اجرای واقعی نقش‌ها باید ماژول مناسب نگاشت نقش JWT را در Prosody نسخه نصب‌شده فعال کنید و اعطای خودکار مدیریت به اولین نفر را غیرفعال کنید. صرف ارسال توکن تضمینی برای مدیریت نیست. ارائه‌دهنده فعلاً نقش اختصاصی پنل است.
- بدون توکن و با توکن کلاس دیگر نباید بتوان وارد تماس شد. ورود اولین شرکت‌کننده، مهمان و میزبان را جداگانه امتحان کنید. تا تأیید این موارد سرویس را عمومی نکنید.
- رمز اتاق در پنل بررسی می‌شود. توکن صادرشده تا یک ساعت معتبر است. ویرایش کاربران باعث قطع تماس فعال یا ابطال فوری توکن نمی‌شود.
- پنج تنظیم ورود به API منتقل می‌شوند. رابط تماس اصلی Jitsi است. تم پنل بر رابط داخلی iframe اعمال نمی‌شود. سایر تنظیمات Jitsi در سرویس اصلی باقی می‌مانند.
- مستندات API در https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe/ قرار دارد.

