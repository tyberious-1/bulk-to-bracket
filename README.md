# Bulk to Bracket

Click the link below to turn your bulk Magic collection into a **synergistic, bracket-aware Commander deck**.

https://tyberious-1.github.io/bulk-to-bracket/

Bulk to Bracket is a web app that lets you:

* choose any Commander — by name, from your owned collection, or by theme/tribe
* import your **ManaBox CSV collection export**
* analyze your owned cards
* pull synergy + averages from EDHREC
* build a **100-card legal Commander deck** using only cards you actually own
* export directly into **Moxfield format**

The builder is designed to preserve **theme synergy** while also covering the **jobs every deck needs** (removal, card draw, ramp).

---

## 🟢 Pauper Commander (PDH) Mode

There's a second page, `pauper.html`, for **Pauper Commander (PDH)** — commander
must be any **uncommon creature, Vehicle or Spacecraft** (legendary or not), and every other nonland
card must be **common** rarity. It's linked from the banner at the top of the
main app, and links back the same way.

PDH has no EDHREC-equivalent synergy site with a usable API, so pauper builds
skip EDHREC entirely and are built from **Scryfall data + your own collection**
only. Full 4-tab parity and partner-commander support both work the same as
the main app — only commander eligibility and card-pool legality change.

---

The build process:

1. Reads what the commander's text needs, where the app understands it
2. Gathers your owned cards: EDHREC matches, theme matches and support cards
3. Fills the support jobs first (ramp, draw, removal, board wipes), then brings each card type up to EDHREC's average, best cards first
4. Swaps in strong matches for the commander, then swaps out cards whose text would do nothing in this deck
5. Builds the mana base, untapped lands first

### App overview

```mermaid
flowchart LR
    U[ManaBox CSV upload] --> T{Pick a tab}
    T --> B[Build a Deck<br/>type a commander]
    T --> C[Your Commanders<br/>owned, ranked by EDHREC decks]
    T --> TH[Theme / Typal<br/>pick a theme or typal first]
    T --> BU[Bottom-Up Build<br/>start from the cards, not a commander]
    T --> A[Collection Analytics<br/>creature types and role coverage]
    TH --> D[What does my collection support?<br/>commander discovery]
    D --> C
    B --> G[Commander-first build]
    C --> G
    TH --> G
    G --> R[Deck, report and plan options]
    BU --> R2[Deck and reliability panel]
    R --> X[Export to Moxfield]
    R2 --> X
```

### Commander-first build

```mermaid
flowchart TD
    A[Commander and owned collection] --> F{Format?}
    F -->|Commander| E[Fetch EDHREC synergy<br/>and average type mix]
    F -->|Pauper| S[Skip EDHREC<br/>Scryfall and collection only]
    E --> TH[Detect themes and plan options]
    S --> TH
    TH --> N[Read commander needs<br/>vehicles, devotion, events, center, partners]
    N --> M{Build modes}
    M -.->|Minimal Build| M1[Stop at commander, lands<br/>and support package]
    M -.->|Curve First| M2[Cap ramp and wipes<br/>boost cheap draw and removal]
    M -.->|Event Engines| M3[Score cards that cause<br/>the commander's events and<br/>link into its center]
    M --> P1[Fun slots<br/>up to 5, never replaced]
    P1 --> P2[Support jobs<br/>ramp, draw, removal, wipes]
    P2 --> P3[Card types up to EDHREC's average,<br/>then the best cards left]
    P3 --> P7[Center upgrades<br/>cards that link into the commander's plan]
    P7 --> P8[Swap out cards whose text does nothing here]
    P8 --> L[Mana base<br/>untapped lands first]
    L --> BR[Bracket estimate]
    BR --> O[Export to Moxfield]
```

### Bottom-Up build

```mermaid
flowchart TD
    A[Owned collection] --> SC[Scan typals and themes<br/>rated Strong, OK or Thin]
    SC --> PL[Pick a plan<br/>typal or theme, optional second layer]
    PL --> AR{Archetype}
    AR --> AG[Aggro]
    AR --> MI[Midrange]
    AR --> CO[Control]
    AG --> RL[Fill roles<br/>ramp, draw, removal, wipes]
    MI --> RL
    CO --> RL
    RL --> PY[Reserve payoff cards]
    PY --> CF[Fill plan creatures<br/>then no-signal filler]
    CF --> LD[Mana base<br/>land count set by archetype]
    LD --> RE[Reliability panel<br/>odds for lands, ramp, draw, removal]
    RE --> X[Export to Moxfield]
```


## 🚀 How It Works

### 1) Pick a Commander

Three ways to get there, all on their own tab:

* **Build a Deck** — type a commander’s name and choose from autocomplete.
* **Your Commanders** — every commander your uploaded collection owns, ranked by how many decks EDHREC has for it, with a one-click **Build** to load it.
* **Theme / Typal** — pick a theme (Aristocrats, Voltron, Storm, Vehicles, Earthbending, …) or a creature type (Elves, Zombies, Allies, …) first, then choose from the owned commanders EDHREC ranks highly for it. Picking a commander here carries the theme along, so the very first deck it builds is already focused on it.

### 2) Upload ManaBox CSV

Export your collection from ManaBox and upload the `.csv`. A full export lists your binders, so you can tick which ones count.

### 3) Generate

The app will:

* parse your collection
* fetch commander info
* fetch EDHREC synergy + averages
* detect themes
* fill the deck with cards that feed the commander and each other, plus removal, draw and ramp
* finalize land ratios
* export the deck

---

## 📁 CSV Requirements

Designed for **ManaBox CSV exports**.

Recommended fields include:

* Name
* Quantity
* Type
* Mana Cost
* Colors
* Tags (optional)

If extra columns are present, the parser safely ignores them.

---

## ❤️ Why This Exists

Most Commander builders assume you own every card.

**Bulk to Bracket** solves the real problem:

> *How do I turn the cards I already own into the strongest, most synergistic Commander deck possible?*

This project bridges the gap between:

* **bulk collection value**
* **EDHREC crowd intelligence**
* **Commander power optimization**

all while staying true to what’s actually in your collection.

---

## Credits

Two-card combo data comes from [Commander Spellbook](https://commanderspellbook.com).

---

## 📜 License

MIT License

Feel free to fork, improve, and build your own collection-aware Commander tools.
