# Foundry VTT v13 Macro Scripts for Pathfinder 2e

A collection of utility macros for **Foundry VTT v13** with **Pathfinder Second Edition (PF2e) System v7.7.4+** to help manage items and character inventories.

## Compatibility

| Software | Version |
|----------|---------|
| Foundry VTT | v13.348 - v13.351+ |
| PF2e System | v7.7.4+ |

## Scripts

### 1. Compendium Fuzzy Search (`compendium-fuzzy-search.js`)

Search for items across all compendiums using fuzzy matching. Great for finding items when you don't remember the exact name.

**Features:**
- Fuzzy search powered by Fuse.js (loaded automatically from CDN)
- Searches across all item compendiums
- Configurable search sensitivity
- Results displayed in chat and console
- Shows item name, type, compendium source, and ID

**Usage:**
1. Create a new macro in Foundry
2. Copy the contents of `compendium-fuzzy-search.js`
3. Set macro type to "Script"
4. Run the macro
5. Enter your search term in the dialog

**Configuration Options:**
```javascript
const CONFIG_OPTIONS = {
  fuseOptions: {
    threshold: 0.4,          // 0 = exact, 1 = match anything
    // ...
  },
  maxResults: 20,            // Max results to show
  searchAllPacks: false,     // Search all or specific PF2e packs
  specificPacks: [           // Default PF2e compendiums
    'pf2e.equipment-srd',    // Equipment, weapons, armor
    'pf2e.spells-srd',       // Spells
    'pf2e.feats-srd',        // Feats
    'pf2e.actionspf2e',      // Actions
    // ...
  ]
};
```

---

### 2. Get Item ID (`get-item-id.js`)

Retrieve the ID and UUID of any item in Foundry VTT.

**Features:**
- Search World Items Directory
- Search specific compendium packs
- Search all compendiums at once
- Search actor inventories
- Automatically copies ID to clipboard (single result)
- Shows ID, UUID, and source information

**Usage:**
1. Create a new macro in Foundry
2. Copy the contents of `get-item-id.js`
3. Set macro type to "Script"
4. Run the macro
5. Select search location and enter item name

**Search Locations:**
- **World Items**: Items in your world's Items Directory
- **All Compendiums**: Search every item compendium
- **Specific Compendium**: Search a single compendium pack
- **Actor Inventory**: Search items owned by a specific actor

---

### 3. Add Item to Character (`add-item-to-character.js`)

Add items to any character sheet by ID, UUID, or from compendiums.

**Features:**
- Add items from World Items Directory
- Add items from compendium packs
- Add items by full UUID
- Batch add multiple items at once
- Set quantity for added items
- Works with any actor type

**Usage:**
1. Create a new macro in Foundry
2. Copy the contents of `add-item-to-character.js`
3. Set macro type to "Script"
4. Run the macro
5. Select character, item source, and enter item ID(s)

**Item Reference Formats:**
- **World Item ID**: `ABC123xyz`
- **Compendium Item**: Select pack (e.g., `pf2e.equipment-srd`) + enter ID
- **Full UUID**: `Compendium.pf2e.equipment-srd.Item.ABC123xyz`

**Adding Multiple Items:**
Enter one item ID per line in the text area to add multiple items at once.

---

### 4. Add Spell to Character (`add-spell-to-character.js`)

Add spells directly to a character's spellcasting entry (spell list).

**Features:**
- Search the PF2e spell compendium by partial name
- Select specific spellcasting entry (Arcane, Divine, Primal, Occult)
- Support for both prepared and spontaneous casters
- Option to add heightened versions of spells
- Shows spell level and traits in search results
- Automatically links spell to the correct spellcasting entry

**Usage:**
1. Create a new macro in Foundry
2. Copy the contents of `add-spell-to-character.js`
3. Set macro type to "Script"
4. Run the macro
5. Select character and spellcasting entry
6. Search for a spell and click to select it
7. Optionally choose a heightened level
8. Click "Add Spell"

**Spellcasting Entry Types:**
- **Prepared** (Wizard, Cleric, Druid) - Spells prepared daily
- **Spontaneous** (Sorcerer, Bard) - Spells known/signature spells
- **Focus** - Focus spells from feats
- **Innate** - Innate spellcasting from ancestry/items

**Heightening:**
Use the "Spell Level" dropdown to add a spell at a higher level than its base. Useful for prepared casters who want to prepare a spell in a higher slot.

---

### 5. AI Game Assistant (`foundry-ai-assistant.js`)

An AI-powered assistant that understands natural language commands and executes them in Foundry.

**Features:**
- Natural language interface - just describe what you want
- Powered by Claude AI (requires Anthropic API key)
- Can search items and spells
- Can create NPCs and add items/spells to them
- Conversational - remembers context within a session

**Usage:**
1. Get an API key from [console.anthropic.com](https://console.anthropic.com)
2. Create a new macro with the script contents
3. Run the macro
4. Enter your API key when prompted (or set it in the script)
5. Type natural language commands!

**Example Commands:**
- "Create a level 5 NPC named Shadow Cultist"
- "Search for alchemist fire"
- "Add a longsword to Shadow Cultist"
- "Add the spell Phantom Pain to Shadow Cultist's occult spells"
- "Create a level 5 occultist NPC with alchemist items and occult spells"

---

### 6. Batch Commands (`batch-commands.js`)

Quick console helper functions for power users. No AI required - just direct function calls.

**Usage:**
1. Open browser console (F12 or Cmd+Option+I)
2. Paste the entire script contents
3. Call functions directly!

**Available Commands:**
```javascript
// Search
await pf2e.search("longsword")
await pf2e.searchSpells("fireball")

// Add items/spells
await pf2e.addItem("Character Name", "longsword")
await pf2e.addSpell("Character Name", "magic missile", "Arcane")

// Create NPCs
await pf2e.createNPC("Shadow Cultist", 5)

// Batch operations
await pf2e.batchAddItems("Character", ["longsword", "chain mail", "backpack"])
await pf2e.batchAddSpells("Character", ["fireball", "haste", "fly"], "Arcane")

// Quick NPC setup
await pf2e.createOccultistAlchemist("Shadow Brewer", 5)

// Utilities
pf2e.listActors()
```

---

## Installation

### Method 1: Create Macros Manually
1. Open Foundry VTT
2. Go to the Macros Directory (bottom hotbar)
3. Create a new macro for each script
4. Set the type to "Script"
5. Copy and paste the script contents
6. Save the macro

### Method 2: Import via Module
You can create a module to automatically include these scripts. See the [Foundry VTT Module Development Guide](https://foundryvtt.com/article/module-development/) for details.

---

## PF2e Compendium Pack Reference

| Pack ID | Contents |
|---------|----------|
| `pf2e.equipment-srd` | Weapons, armor, shields, equipment |
| `pf2e.spells-srd` | All spells |
| `pf2e.feats-srd` | All feats |
| `pf2e.actionspf2e` | Actions and activities |
| `pf2e.consumable-effects` | Consumable item effects |
| `pf2e.spell-effects` | Spell effects |
| `pf2e.feat-effects` | Feat effects |
| `pf2e.conditionitems` | Conditions |
| `pf2e.ancestries` | Ancestries |
| `pf2e.backgrounds` | Backgrounds |
| `pf2e.classes` | Classes |
| `pf2e.heritages` | Heritages |

## PF2e Item Types

Common item types in PF2e:
- `weapon` - Weapons
- `armor` - Armor and shields
- `equipment` - General equipment
- `consumable` - Potions, scrolls, etc.
- `treasure` - Coins, gems, art objects
- `backpack` - Containers
- `spell` - Spells
- `feat` - Feats
- `action` - Actions
- `ancestry` - Ancestries
- `background` - Backgrounds
- `class` - Classes
- `heritage` - Heritages
- `effect` - Temporary effects
- `condition` - Conditions

---

## API Reference

These scripts use the following Foundry VTT v13 APIs:

### Compendiums
```javascript
// Get a compendium pack
const pack = game.packs.get('module.packname');

// Get the index (metadata only, fast)
const index = await pack.getIndex();

// Get full document
const item = await pack.getDocument(itemId);

// Get all documents
const items = await pack.getDocuments();
```

### Items
```javascript
// Get world item by ID
const item = game.items.get(itemId);

// Find item by name
const item = game.items.find(i => i.name === 'Item Name');

// Get item by UUID
const item = await fromUuid('Compendium.dnd5e.items.Item.ABC123');
```

### Actors
```javascript
// Get actor by ID
const actor = game.actors.get(actorId);

// Find actor by name
const actor = game.actors.find(a => a.name === 'Character Name');

// Add item to actor
await actor.createEmbeddedDocuments('Item', [itemData]);

// Get actor's items
const items = actor.items;
```

---

## Troubleshooting

### Fuse.js fails to load
The fuzzy search script loads Fuse.js from a CDN. If you're running Foundry without internet access, you'll need to:
1. Download Fuse.js manually
2. Host it locally or include it in a module
3. Update the script URL

### Items not found
- Make sure you're using the correct ID format
- Check if the compendium pack name is correct
- For UUIDs, use the full format: `Compendium.packname.Item.itemId`

### Permission errors
- Make sure you have permission to modify the target actor
- GMs can modify any actor
- Players can only modify actors they own

---

## License

These scripts are provided as-is for use with Foundry VTT. Feel free to modify and distribute.

