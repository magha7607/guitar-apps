# Home

A private dashboard for one person's home, built for iPhone and iPad and hosted on Cloudflare Workers.

| Screen | What it does | Connects through |
| --- | --- | --- |
| Climate | Current temperature, setpoint, mode, Eco | Google Nest (official Device Access API) |
| Cameras | Snapshots, live view, recent events, light and siren | Ring and Google Nest |
| Water | Timed watering, status, weekly schedules | Tuya cloud |
| Garage | Open, close, stop, light. Shows setup steps until connected | ratgdo on your home network |
| Health | Today's activity and 7- and 30-day trends | An iPhone Shortcut reading Apple Health |
| Activity log | Every action, who took it, and whether it worked | Stored by the app |

## Try it locally

You need Node.js 22.19 or newer (24 recommended).

```bash
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>. Demo mode simulates every device and fills in two months of sample health data. It needs no accounts and contacts no outside service.

Other commands: `npm test`, `npm run build`, and `npm run preview`, which serves the production build in demo mode on <http://127.0.0.1:8787>.

## Setup guide

Each device is independent. Set up Cloudflare first, then add devices in any order. Anything you skip shows "Not set up" in the app.

Run every command below from the `home-app` folder. To save a secret, run `npx wrangler secret put NAME` and paste the value when asked. Secrets take effect right away and are never stored in this repository.

### All secrets at a glance

| Secret | Needed for | Value |
| --- | --- | --- |
| `OWNER_EMAIL` | Always | The one email address allowed in |
| `ACCESS_TEAM_DOMAIN` | Always | `yourteam.cloudflareaccess.com` |
| `ACCESS_AUD` | Always | The Access application's AUD tag |
| `TOKEN_ENCRYPTION_KEY` | Nest, Ring, Tuya | Output of `openssl rand -base64 48` |
| `NEST_PROJECT_ID` | Nest | Device Access project ID |
| `NEST_CLIENT_ID` | Nest | Google OAuth client ID |
| `NEST_CLIENT_SECRET` | Nest | Google OAuth client secret |
| `NEST_PUBSUB_SUBSCRIPTION` | Nest camera events (optional) | `projects/PROJECT/subscriptions/nest-events` |
| `NEST_PUBSUB_KEY` | Nest camera events (optional) | Service account JSON key |
| `RING_REFRESH_TOKEN` | Ring | Token from `ring-auth-cli` |
| `TUYA_ACCESS_ID` | Water tap | Tuya Access ID / Client ID |
| `TUYA_ACCESS_SECRET` | Water tap | Tuya Access Secret / Client Secret |
| `TUYA_DEVICE_ID` | Water tap | The tap's device ID |
| `GARAGE_ACCESS_CLIENT_ID` | Only the alternative garage route | Access service token client ID |
| `GARAGE_ACCESS_CLIENT_SECRET` | Only the alternative garage route | Access service token client secret |
| `GARAGE_BASIC_AUTH` | Optional | `user:password` if you added a login to the ratgdo web page |

Apple Health needs no Worker secret. You create its upload token inside the app.

### 1. Cloudflare

The app is configured for `home.murtazaagha.com`. To use another address, change both `routes` and `APP_ORIGIN` in `wrangler.jsonc`.

**Protect the address first.**

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/), open **Zero Trust**. If this is your first visit, pick a team name and a plan. The free plan is enough. Your team domain is `TEAMNAME.cloudflareaccess.com`.
2. Go to **Zero Trust → Access controls → Applications → Create new application → Self-hosted and private**.
3. Choose **Add public hostname**, enter `home` as the subdomain, and pick `murtazaagha.com`. Leave the path empty.
4. Create an Access policy with the action **Allow** and one **Include** rule: **Emails**, containing only your email address.
5. Choose how you sign in. One-time PIN by email works, and Google or another provider with two-step verification is stronger. You can also turn on **independent MFA**.
6. Set **Session Duration** to something like one week, then select **Create**.
7. Edit the application and copy the **Application Audience (AUD) Tag** from **Additional settings**.

**Deploy and add the required secrets.**

```bash
npx wrangler login
npm run deploy
npx wrangler secret put OWNER_EMAIL
npx wrangler secret put ACCESS_TEAM_DOMAIN
npx wrangler secret put ACCESS_AUD
openssl rand -base64 48 | npx wrangler secret put TOKEN_ENCRYPTION_KEY
```

The first deploy also creates the `home-app-health` database. Until the first three secrets are set, the app refuses every visitor. Keep the encryption key unchanged afterwards, because replacing it means reconnecting Nest.

Open <https://home.murtazaagha.com> and sign in. On iPhone or iPad, use Safari's **Share → Add to Home Screen** to install it.

### 2. Google Nest

1. Sign in to the [Device Access Console](https://console.nest.google.com/device-access) with the personal Gmail account that owns your Nest devices and pay the one-time US$5 fee. Google Workspace accounts aren't accepted.
2. In [Google Cloud](https://console.cloud.google.com/), create a project and enable the **Smart Device Management API**.
3. Under **Google Auth Platform**, set up the consent screen with audience **External**. Then choose **Publish app** so it's in production. Apps left in testing lose access every 7 days. Google will warn that the app is unverified when you sign in, which is expected for a personal app.
4. Create an OAuth client of type **Web application** with this authorized redirect URI: `https://home.murtazaagha.com/api/nest/callback`.
5. Back in the Device Access Console, create a project and paste in the OAuth client ID. You can leave events off for now.
6. Save the secrets:

```bash
npx wrangler secret put NEST_PROJECT_ID      # the Device Access project ID
npx wrangler secret put NEST_CLIENT_ID
npx wrangler secret put NEST_CLIENT_SECRET
```

7. Open the app, go to **Climate**, tap **Connect Nest**, and allow your devices.

The app keeps the Google refresh token encrypted on the server and renews access every hour.

**Nest camera events (optional).** Google only delivers camera events through Pub/Sub. In the same Google Cloud project, open Cloud Shell and run:

```bash
P=$(gcloud config get-value project)
gcloud services enable pubsub.googleapis.com
gcloud pubsub topics create nest-events
gcloud pubsub topics add-iam-policy-binding nest-events \
  --member="group:sdm-publisher@googlegroups.com" --role="roles/pubsub.publisher"
gcloud pubsub subscriptions create nest-events --topic=nest-events \
  --message-retention-duration=1d --expiration-period=never
gcloud iam service-accounts create home-app
SA="home-app@$P.iam.gserviceaccount.com"
gcloud pubsub subscriptions add-iam-policy-binding nest-events \
  --member="serviceAccount:$SA" --role="roles/pubsub.subscriber"
gcloud iam service-accounts keys create key.json --iam-account="$SA"
echo "projects/$P/topics/nest-events"
echo "projects/$P/subscriptions/nest-events"
```

In the Device Access Console, open your project, enable events with a Pub/Sub topic, and paste the topic name. Download `key.json`, then:

```bash
npx wrangler secret put NEST_PUBSUB_SUBSCRIPTION   # the subscription name printed above
npx wrangler secret put NEST_PUBSUB_KEY < key.json
rm key.json
```

Pub/Sub may ask for a billing account. Home use fits well inside its free allowance. The app collects events every hour and whenever you open it.

Limits set by Google: live view ends after 5 minutes, and previews come from recent events, so they need Pub/Sub. Google offers no on-demand snapshot. Older cameras need to be in the Google Home app for live view.

### 3. Ring

1. On your computer, run `npx -p ring-client-api ring-auth-cli`.
2. Enter your Ring email, password, and verification code. They go to Ring only.
3. Copy the long token it prints and save it with `npx wrangler secret put RING_REFRESH_TOKEN`.

Ring replaces this token each time it's used, and the app stores the new one automatically. Don't reuse the same token in another program. If the app says Ring signed it out, repeat these steps.

This connection uses Ring's unofficial interface, the same one `ring-client-api` uses. Ring can change it without notice. If that happens, the app shows the last known status and an error, and the rest of the app keeps working. The addresses to fix are at the top of `worker/providers/ring.ts`. Ring's official API is limited to approved partners.

### 4. Tuya water tap

1. Create an account at the [Tuya Developer Platform](https://platform.tuya.com/).
2. Go to **Cloud → Project Management**. If asked, activate **IoT Core** and choose the free trial edition.
3. Select **Create Cloud Project**. Set the development method to **Smart Home** and the data center to **Western America**, which covers Canadian accounts. Authorize the suggested services, including IoT Core.
4. Open the project and go to **Devices → Link App Account → Add App Account**. In the Tuya app, tap **Me**, then the scan icon, and scan the QR code.
5. Copy the tap's **Device ID** from **All Devices**, and the **Access ID** and **Access Secret** from **Overview**.

```bash
npx wrangler secret put TUYA_ACCESS_ID
npx wrangler secret put TUYA_ACCESS_SECRET
npx wrangler secret put TUYA_DEVICE_ID
```

Tuya's free IoT Core access expires. When the app reports that, return to the Tuya platform, find **IoT Core**, and choose **Extend Trial Period**.

Water always runs on a timer, up to 60 minutes by default. The app turns it off when time is up and retries if the tap doesn't answer. On irrigation valves it also sets the valve's own shut-off timer as a backup. Schedules run from this app, so remove any duplicate schedules in the Tuya app. A scheduled run that is more than 10 minutes late is skipped.

### 5. Garage door (later)

myQ has no way for other apps to control the door, so this uses a [ratgdo](https://ratcloud.llc/) board wired to the opener.

1. Check the learn button on the opener. Yellow, purple, brown, orange, and red buttons on Chamberlain, LiftMaster, and Craftsman openers work. A white button (Security+ 3.0) does not.
2. Flash the ESPHome firmware with the [ratgdo web installer](https://ratgdo.github.io/esphome-ratgdo/), wire the board as shown there, and join it to Wi-Fi.
3. In your router, reserve a fixed IP address for the board. Open that address in a browser and run the door fully open and closed once.
4. Pick a device at home that stays on, such as a Raspberry Pi. In the Cloudflare dashboard, open [Workers VPC → Tunnels](https://dash.cloudflare.com/?to=/:account/workers/vpc/tunnels), create a tunnel, and run the install command it gives you on that device.
5. Create a private service for the board, using your tunnel ID and the board's address:

```bash
npx wrangler vpc service create garage --type http --http-port 80 --tunnel-id TUNNEL_ID --ipv4 192.168.1.50
```

6. In `wrangler.jsonc`, uncomment the `vpc_services` line, paste in the service ID, and run `npm run deploy`.

This keeps the board off the public internet. Workers VPC is in beta and currently free.

**Alternative route.** If Workers VPC isn't available, publish the board through a tunnel hostname such as `garage.murtazaagha.com`. Protect that hostname with its own Access application whose only policy uses the **Service Auth** action for a service token (**Zero Trust → Access controls → Service credentials → Service Tokens**). Then set `GARAGE_ACCESS_CLIENT_ID` and `GARAGE_ACCESS_CLIENT_SECRET`, put the `https://` address in `GARAGE_URL`, and deploy.

### 6. Apple Health

Apple Health has no online access, so an iPhone Shortcut reads your numbers and sends them directly to this app. They're stored in your own Cloudflare D1 database, one record per day. Sending the same day again updates that record.

Three things to know before you start:

- **Your iPhone must be unlocked** when the Shortcut runs. Apple blocks Health access while the phone is locked.
- **Only include readings you actually have.** If the Health app has nothing for a reading, iOS stops the whole Shortcut with "No Samples Found". An iPhone alone records steps, distance, and usually active energy. Heart rate and exercise minutes normally need a watch or another tracker.
- **Shortcuts can't read past workouts.** Apple doesn't offer that. Tap **Log** on the Health screen, or use the optional Log Workout shortcut below. Exercise minutes are collected automatically if you have them.

#### Step 1: Let the Shortcut through Cloudflare Access

A Shortcut can't complete the Cloudflare sign-in, so one exact address is exempted. The app guards that address itself.

1. Go to **Zero Trust → Access controls → Applications** and edit your Home application.
2. Under **Destinations → Public path overrides**, select **Manage public paths**.
3. Enter `/ingest/health` exactly, with no `*`, and select **Add path pattern**. Then select **Apply**, followed by **Save** on the application.
4. Open `https://home.murtazaagha.com/ingest/health` in a private browser window. You should see `Use POST.` Opening the main address should still ask you to sign in.

#### Step 2: Create an upload token

On your iPhone, open the app, go to **Health**, tap **Create upload token**, and confirm. Copy the token. It's shown only once. You can create a separate token for each device and remove any of them later.

#### Step 3, option A: Build the Shortcut on a Mac

iPhones only import signed shortcuts, and signing needs Apple's tool on a Mac. In the `home-app` folder on a Mac with Node.js installed and signed in to iCloud, run:

```bash
npm run shortcut
```

That includes steps, distance, and active energy for the last 30 days. Add only what your Health app has:

```bash
npm run shortcut -- --include sleep,weight
npm run shortcut -- --include all        # adds exercise, sleep, weight, resting, heart
npm run shortcut -- --only steps,distance
```

Other options: `--workout` also builds a Log Workout shortcut, `--days 7` shortens the window, and `--source "My iPhone"` counts totals from one device if a phone and a watch are being added together, and `--url` changes the address.

AirDrop the file created in `shortcuts/` to your iPhone and add it. You can also open it on the Mac and let iCloud sync it over. Paste your token when asked. The generated file never contains the token, and signing sends only the shortcut's steps to Apple. If you skipped the question, paste the token into the first **Text** action.

The generator follows the format of other health shortcuts, but it hasn't been tried on a real iPhone. Open the shortcut after adding it and check that each **Type** is filled in. If one is blank, choose it again. If a reading later stops with "No Samples Found", delete the five actions under its comment.

#### Step 3, option B: Build the Shortcut by hand on your iPhone

This simpler version sends today's totals.

1. Open the **Shortcuts** app and tap **+**. If it asks you to describe a shortcut, tap **Edit**. Name the shortcut `Sync Health`.
2. Add the action **Find Health Samples**. Set **Type** to **Steps** and **Start Date** to **is today**.
3. Add **Calculate Statistics** and set it to **Sum** of the Health Samples. Touch and hold the result, choose **Rename**, and call it `Steps`.
4. Repeat steps 2 and 3 for each other reading you have:

   | Type in Shortcuts | Extra setting | Statistics | Field name |
   | --- | --- | --- | --- |
   | Steps | | Sum | `steps` |
   | Walking + Running Distance | Unit: km | Sum | `distance_km` |
   | Active Calories (Active Energy on some versions) | Unit: kcal | Sum | `active_kcal` |
   | Exercise Time (or Exercise Minutes) | Unit: min | Sum | `exercise_min` |
   | Resting Heart Rate | | Average | `resting_hr` |
   | Heart Rate | | Average | `avg_hr` |

5. Add **Get Contents of URL** and enter `https://home.murtazaagha.com/ingest/health`. Tap the arrow to expand it.
6. Set **Method** to **POST**.
7. Under **Headers**, add a header with the key `X-Health-Token` and paste your token as the value.
8. Set **Request Body** to **JSON**. For each reading, tap **Add new field → Text**, type the field name from the table as the key, and choose the matching result as the value.

If your iPhone is set to a language other than English, set each date you send to the **ISO 8601** format.

Add occasional readings at the very end, each followed by its own **Get Contents of URL** action set up like steps 5 to 8. That way your daily totals are already saved if iOS finds nothing.

**Weight**

1. Add **Find Health Samples** with Type **Weight**, Start Date **is in the last 30 days**, unit **kg**, Sort by **Start Date**, Order **Latest First**, and Limit **1**.
2. In a new **Get Contents of URL**, add two Text fields. For `weight_kg`, choose the Health Samples result, tap it, and pick **Value**. For `weight_date`, do the same and pick **Start Date**.

**Sleep**

1. Add **Find Health Samples** with Type **Sleep** and Start Date **is in the last 2 days**.
2. Add **Repeat with Each** and put a **Text** action inside it.
3. In that Text action, insert **Repeat Item** three times with `|` between them. Tap the first and pick **Start Date**, the second **End Date**, and the third **Value**.
4. After **End Repeat**, add **Combine Text** with **New Lines**.
5. In a new **Get Contents of URL**, send the combined text as `sleep_samples` and add a second field `window_days` set to `2`. The app works out how long you slept and ignores time awake.

The hand-built totals only cover today, so run it in the evening. The Mac-built version also fills in earlier days.

#### Step 4: Run it once

Tap the shortcut. Allow each Health reading, and choose **Always Allow** when asked about sending data to your address. If iOS complains about sharing many items, turn on **Settings → Apps → Shortcuts → Advanced → Allow Sharing Large Amounts of Data**. Your numbers should now be on the Health screen.

#### Step 5: Make it automatic

On iOS 27:

1. Open **Sync Health**, tap **Edit**, then **Automation**.
2. Choose **Time of Day**, pick a time you're usually using your phone, such as 9:00 PM, and repeat daily.
3. Tap the arrow beside the trigger. Leave the automation on and turn **Confirm Before Run** off.

On iOS 26 and earlier, open the **Automation** tab, tap **+**, choose **Time of Day** and **Run Immediately**, then select **Sync Health**.

A timed run fails whenever the phone is locked. Two ways around that are to use the **App** trigger for an app you open every evening, or to leave confirmation on so iOS sends a reminder you can tap. To sync whenever you like, tap the shortcut, add it to your Home Screen, or use **Run Sync Health now** on the Health screen.

Don't share your copy of the shortcut, since it contains your token. If a token leaks, tap **Remove** next to it on the Health screen and create another. **Delete all health data** erases everything stored here.

#### Upload format

`POST /ingest/health` with the header `X-Health-Token: <token>` and a JSON body. Every field is optional, `date` defaults to today, and numbers may be text.

```json
{
  "date": "2027-01-31",
  "steps": 8421,
  "distance_km": 6.2,
  "active_kcal": 480,
  "exercise_min": 35,
  "sleep_min": 432,
  "resting_hr": 58,
  "avg_hr": 74,
  "weight_kg": 78.4,
  "workouts": [{ "type": "Run", "minutes": 30, "kcal": 310, "distance_km": 5.1 }]
}
```

Also accepted: `distance_mi`, `active_kj`, `sleep_hours`, `sleep_seconds`, `weight_lb`, a `days` list of objects like the one above, and a per-reading date such as `weight_date` or `sleep_date`. The generated shortcut sends one line per sample in `steps_samples`, `distance_samples`, `energy_samples`, `exercise_samples`, `resting_hr_samples`, `hr_samples`, and `weight_samples` (`start|value|unit`), and `sleep_samples` (`start|end|stage`). Sleep is filed under the morning you woke up. See `worker/health/parse.ts` for details.

## Settings

Non-secret settings live under `vars` in `wrangler.jsonc`. Run `npm run deploy` after changing them.

| Setting | Default | Purpose |
| --- | --- | --- |
| `APP_ORIGIN` | `https://home.murtazaagha.com` | Public address of the app |
| `DEMO_MODE` | `false` | `true` serves simulated data, still behind sign-in |
| `HOME_TIMEZONE` | `America/Toronto` | Time zone for schedules and health days |
| `WATER_MAX_MINUTES` | `60` | Longest single watering run, up to 120 |
| `TUYA_REGION` | `us` | `us`, `us-e`, `eu`, `eu-w`, `in`, `cn`, or `sg` |
| `TUYA_SWITCH_CODE` | automatic | Override the on/off control name |
| `TUYA_COUNTDOWN_CODE` | automatic | Override the valve timer name, or `none` |
| `GARAGE_URL` | empty | Only for the alternative garage route |
| `GARAGE_DOOR_ENTITY` | `Door` | Name of the door in ESPHome |

To try real devices locally, copy `.dev.vars.example` to `.dev.vars`, fill it in, and run `npm run dev -- --live`. Nest sign-in then needs `http://127.0.0.1:8787/api/nest/callback` as an extra redirect URI. Use a separate Ring token for local testing.

## Security and privacy

- Cloudflare Access guards the address, and the Worker checks the signed Access token and your email on every request. `workers.dev` and preview addresses are off.
- Device credentials stay on the server. Stored tokens are encrypted with AES-GCM.
- Opening or closing the garage, starting water, turning on a schedule, sounding a siren, and managing health tokens need confirmation. The server enforces this with a single-use approval.
- Every action is written to the activity log before it runs.
- `/ingest/health` accepts only `POST` with a valid device token. It can add health data and can't read data or reach any other part of the app. Only a hash of each token is stored. The token appears in your browser once, when you create it.
- Health data goes from your iPhone to your Cloudflare account and nowhere else. Readings are kept out of logs.
- There is no sharing, analytics, or third-party script. Pages are marked `noindex`.

## Project layout

```
src/        React interface
shared/     Types used by both sides
worker/     Cloudflare Worker, Durable Object, device clients, health storage
scripts/    Local dev runner, Shortcut generator, icon generator
tests/      Vitest suites
```
