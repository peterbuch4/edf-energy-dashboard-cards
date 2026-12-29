# EDF Energy Cards — private beta 0.3.0

Four unofficial, read-only Home Assistant dashboard cards by PeterBuch4. Designed for Steve Kirtley's EDF Energy (UK) integration:
https://github.com/stevekirtley/HomeAssistant-EDFEnergy

## Upgrade existing beta
Replace the four JavaScript files in your existing /config/www/edf/ folder. Change each existing resource query string to ?v=2 (do not add duplicate resources), then refresh Home Assistant. Existing card configurations and demo entities remain valid.

## Marketplace-ready single-file build (private beta)
The root file `edf-energy-dashboard-cards.js` bundles all four cards. For a manual single-file install, copy it to `/config/www/edf/` and add `/local/edf/edf-energy-dashboard-cards.js?v=0.3.0` as a JavaScript module. Use either the bundle or the four separate modules below, not both. Existing YAML card types are unchanged. The repository is not public or submitted to the Marketplace.

## Install for testing
1. Install and configure EDF Energy (UK) in Home Assistant. These cards are not themselves an integration or a HACS release.
2. Copy the four JS files into /config/www/edf/.
3. In Settings > Dashboards > Resources (advanced mode may be needed), add each as a JavaScript module:
   - /local/edf/edf-tariff-ev-card.js?v=2
   - /local/edf/edf-energy-account-card.js?v=2
   - /local/edf/edf-energy-savings-card.js?v=2
   - /local/edf/edf-rewards-card.js?v=2
4. Reload the HA page/app. Add the cards through the dashboard editor, or use the YAML snippets below. If auto detection finds multiple meters/accounts, select the desired entity in each card's visual editor.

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

## Rewards
```yaml
type: custom:edf-rewards-card
title: EDF Rewards
```
Shows the merged free electricity session feed, Sunday Saver enrolment, current and upcoming windows, countdowns and special event booking status where available. Historical free-window time is calculated from documented session history with overlapping times merged; it does not measure actual kWh or savings. The card does not enrol or book sessions. Confirm eligibility and offers in EDF's own account.

## Test checklist
- EDF GoElectric or single-rate tariff (and smart charging, if used).
- Confirm prices and the timeline match EDF, including overnight and next-day rates.
- Confirm balance sign, statement period, and variable/fixed payment display.
- Compare daily grid usage and costs against the EDF integration.
- Validate flat baseline: kWh × unit rate / 100 + standing charge / 100; savings = baseline − actual.
- Verify rewards windows against EDF, including multiple or overlapping sessions, enrolment and booking status.
- Try changed rates, missing data, multiple meters, and a device restart.
- Test dashboard scroll, resize and refresh on desktop and iPhone/Android.
- Share screenshots with account/meter IDs, personal details, balances and credentials redacted as desired. Never send EDF passwords/tokens.

This is a private beta. JavaScript syntax and mocked entity tests have passed, but no live EDF Home Assistant account has been tested. Not affiliated with EDF, Kraken or the integration developer. No HACS submission or public release yet.


## Support development

If you find these cards useful and would like to support future development, you are welcome to buy me a coffee. Contributions are entirely optional and the cards will always remain free.

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/peterbuch4)
