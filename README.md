# EDF Energy Dashboard Cards — v0.3.2 beta

Four unofficial, read-only Home Assistant dashboard cards by PeterBuch4: Tariff & EV, Account, Savings and Rewards. They display entities from Steve Kirtley's [EDF Energy (UK) integration](https://github.com/stevekirtley/HomeAssistant-EDFEnergy), not a separate supplier API.

**Beta:** JavaScript syntax and mocked entity tests have passed; live EDF customer accounts have not yet been verified. Please check your figures against EDF and report any mismatches. Not affiliated with EDF, Kraken or the integration developer.

## Screenshots

Example data shown for illustration.

| Tariff & EV | Energy Account |
| :---: | :---: |
| ![EDF Tariff and EV](edf-tariff-ev.png) | ![EDF Energy Account](edf-account.png) |

| Energy Savings | Rewards |
| :---: | :---: |
| ![EDF Energy Savings](edf-savings.png) | ![EDF Rewards](edf-rewards.png) |

## Installation

First install and configure the EDF Energy (UK) integration in Home Assistant. These are dashboard cards, not an integration.

### HACS / Marketplace custom repository
Once this repository is public, open HACS, choose Custom repositories from the three-dot menu, enter https://github.com/peterbuch4/edf-energy-dashboard-cards and choose Dashboard (or Lovelace, depending on your version). Download the card, refresh Home Assistant, and add the individual cards using the dashboard editor. This is a custom repository installation; default Marketplace listing is not guaranteed.

### Manual installation (recommended single file)
1. Copy `edf-energy-dashboard-cards.js` to `/config/www/edf/`.
2. In Settings > Dashboards > Resources (advanced mode may be needed), add `/local/edf/edf-energy-dashboard-cards.js?v=0.3.2` as a JavaScript module.
3. Reload the HA page/app and add the cards through the dashboard editor or use the YAML below.
4. If auto detection finds multiple meters/accounts, select the desired entity in each card's visual editor.

Existing beta users can either replace the four individual JS files in their existing /config/www/edf/ folder and change each existing resource query string to ?v=0.3.2, or switch to the single-file bundle above. Remove the old resources before adding the bundle. **Do not load both installation methods.** Existing YAML card types remain unchanged.

## Tariff & EV
```yaml
type: custom:edf-tariff-ev-card
title: EDF Tariff & EV
```
For renamed entities, select current rate, next rate, off-peak status, today/tomorrow event entities manually. Select a smart-charging dispatch binary sensor if available. Smart dispatch prices may be conditional on actual EV charging. This is a display card, not an automation or controller.

## Account
```yaml
type: custom:edf-energy-account-card
title: EDF Energy Account
```
Shows balance, last bill, next payment, and refund information where available. Positive EDF balances are credit. Optional payment schedule and refund sections can be hidden in the editor. No financial transactions or refund actions are performed. Variable payments display without an invented amount.

## Savings
```yaml
type: custom:edf-energy-savings-card
title: EDF Energy Savings
baseline_name: Standard tariff
baseline_rate_p: 28
baseline_standing_p: 50
```
The rates above are **examples only**. Replace them with the alternative tariff unit rate (pence/kWh) and standing charge (pence/day) for your region and comparison date. The card compares the last complete day of imported electricity, including standing charges, using matching consumption and cost periods. The EDF API can lag by days. It is not today's live usage and does not calculate solar or battery savings.

Alternatively select the integration's tariff comparison cost entity (created via the integration's Tariff Comparison configuration). For beta safety, both cost sensors must have matching complete interval bounds and correspond to the same import meter. If the integration does not expose comparison intervals, use the manual flat-rate mode. Optional month/year savings sensors must be already-calculated GBP amounts for the relevant calendar periods; the card does not compute or store them.

Savings shows an amber warning when the latest consumption date is 3–6 days old and a red warning from 7 days onwards. Both Savings and Rewards fit their content automatically in Sections dashboards.

## Rewards

The button opens [EDF Flextras](https://www.edfenergy.com/flextras-rewards). Open the EDF app for personal rewards.
```yaml
type: custom:edf-rewards-card
title: EDF Rewards
```
Shows the merged free electricity session feed, Sunday Saver enrolment, current and upcoming windows, countdowns and special event booking status where available. Historical free-window time is calculated from documented session history with overlapping times merged; it does not measure actual kWh or savings. The card does not enrol or book sessions. Confirm eligibility and offers in EDF's own account.

## Beta feedback and troubleshooting
- EDF GoElectric or single-rate tariff (and smart charging, if used).
- Confirm prices and the timeline match EDF, including overnight and next-day rates.
- Confirm balance sign, statement period, and variable/fixed payment display.
- Compare daily grid usage and costs against the EDF integration.
- Validate flat baseline: kWh × unit rate / 100 + standing charge / 100; savings = baseline − actual.
- Verify rewards windows against EDF, including multiple or overlapping sessions, enrolment and booking status.
- Try changed rates, missing data, multiple meters, and a device restart.
- Test dashboard scroll, resize and refresh on desktop and iPhone/Android.
- Report issues with your Home Assistant version, card version, tariff type, and redacted screenshots or entity details. Never share passwords, tokens, account or meter IDs, or personal details.

## Support development

If you find these cards useful and would like to support future development, you are welcome to buy me a coffee. Contributions are entirely optional and the cards will always remain free.

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/peterbuch4)
