/**
 * Foundry VTT v13 - Batch Command Executor
 * For Pathfinder Second Edition (PF2e) System v7.7.4+
 * 
 * Quick helper functions you can paste in the console and call directly.
 * No AI required - just call the functions with parameters.
 * 
 * Usage: Paste this entire script in the browser console (F12 -> Console),
 * then call the functions like: await pf2e.addItem("Character Name", "longsword")
 */

// Create global namespace
window.pf2e = window.pf2e || {};

/**
 * Search for items by name
 * @example await pf2e.search("longsword")
 * @example await pf2e.search("alchemist fire", "pf2e.equipment-srd")
 */
pf2e.search = async function(term, packId = null) {
  const packs = packId 
    ? [game.packs.get(packId)].filter(Boolean)
    : game.packs.filter(p => p.documentName === 'Item');
  
  const results = [];
  const searchTerm = term.toLowerCase();
  
  for (const pack of packs) {
    const index = await pack.getIndex();
    const matches = index.filter(e => e.name.toLowerCase().includes(searchTerm));
    
    for (const m of matches.slice(0, 5)) {
      results.push({
        name: m.name,
        type: m.type,
        uuid: `Compendium.${pack.collection}.Item.${m._id}`
      });
    }
  }
  
  console.table(results.slice(0, 15));
  return results;
};

/**
 * Search for spells
 * @example await pf2e.searchSpells("fireball")
 */
pf2e.searchSpells = async function(term) {
  const pack = game.packs.get('pf2e.spells-srd');
  const index = await pack.getIndex({ fields: ['name', 'system.level'] });
  const searchTerm = term.toLowerCase();
  
  const results = index
    .filter(e => e.name.toLowerCase().includes(searchTerm))
    .slice(0, 15)
    .map(e => ({
      name: e.name,
      level: e.system?.level?.value ?? '?',
      uuid: `Compendium.pf2e.spells-srd.Item.${e._id}`
    }));
  
  console.table(results);
  return results;
};

/**
 * Add an item to a character by searching for it
 * @example await pf2e.addItem("Valeros", "longsword")
 * @example await pf2e.addItem("Valeros", "Compendium.pf2e.equipment-srd.Item.ABC123")
 */
pf2e.addItem = async function(actorName, itemNameOrUUID, quantity = 1) {
  // Find actor
  const actor = game.actors.find(a => a.name.toLowerCase().includes(actorName.toLowerCase()));
  if (!actor) throw new Error(`Actor "${actorName}" not found`);
  
  let item;
  
  // Check if it's a UUID
  if (itemNameOrUUID.startsWith('Compendium.')) {
    item = await fromUuid(itemNameOrUUID);
  } else {
    // Search for the item
    const results = await pf2e.search(itemNameOrUUID);
    if (results.length === 0) throw new Error(`No items found matching "${itemNameOrUUID}"`);
    
    // Use the first result
    item = await fromUuid(results[0].uuid);
    console.log(`Using: ${results[0].name} (${results[0].uuid})`);
  }
  
  if (!item) throw new Error('Item not found');
  
  const itemData = item.toObject();
  delete itemData._id;
  if (itemData.system?.quantity) itemData.system.quantity = quantity;
  
  const created = await actor.createEmbeddedDocuments('Item', [itemData]);
  console.log(`✓ Added "${created[0].name}" to ${actor.name}`);
  return created[0];
};

/**
 * Add a spell to a character
 * @example await pf2e.addSpell("Ezren", "magic missile")
 * @example await pf2e.addSpell("Ezren", "fireball", "Arcane")
 */
pf2e.addSpell = async function(actorName, spellNameOrUUID, entryHint = null) {
  // Find actor
  const actor = game.actors.find(a => a.name.toLowerCase().includes(actorName.toLowerCase()));
  if (!actor) throw new Error(`Actor "${actorName}" not found`);
  
  // Find spellcasting entry
  let entry;
  const entries = actor.items.filter(i => i.type === 'spellcastingEntry');
  
  if (entries.length === 0) throw new Error(`${actor.name} has no spellcasting entries`);
  
  if (entryHint) {
    const hint = entryHint.toLowerCase();
    entry = entries.find(e => 
      e.name.toLowerCase().includes(hint) || 
      e.system?.tradition?.value?.toLowerCase().includes(hint)
    );
  }
  entry = entry || entries[0];
  
  let spell;
  
  // Check if it's a UUID
  if (spellNameOrUUID.startsWith('Compendium.')) {
    spell = await fromUuid(spellNameOrUUID);
  } else {
    // Search for the spell
    const results = await pf2e.searchSpells(spellNameOrUUID);
    if (results.length === 0) throw new Error(`No spells found matching "${spellNameOrUUID}"`);
    
    spell = await fromUuid(results[0].uuid);
    console.log(`Using: ${results[0].name} (Level ${results[0].level})`);
  }
  
  if (!spell) throw new Error('Spell not found');
  
  const spellData = spell.toObject();
  delete spellData._id;
  spellData.system.location = { value: entry.id };
  
  const created = await actor.createEmbeddedDocuments('Item', [spellData]);
  console.log(`✓ Added "${created[0].name}" to ${actor.name}'s ${entry.name}`);
  return created[0];
};

/**
 * Create a new NPC
 * @example await pf2e.createNPC("Shadow Cultist", 5)
 */
pf2e.createNPC = async function(name, level = 1) {
  const actor = await Actor.create({
    name: name,
    type: 'npc',
    system: {
      details: { level: { value: level } }
    }
  });
  console.log(`✓ Created NPC "${actor.name}" (Level ${level})`);
  return actor;
};

/**
 * List all actors
 * @example pf2e.listActors()
 */
pf2e.listActors = function() {
  const actors = game.actors.map(a => ({
    name: a.name,
    type: a.type,
    level: a.system?.details?.level?.value ?? '?',
    id: a.id
  }));
  console.table(actors);
  return actors;
};

/**
 * Batch add multiple items to an actor
 * @example await pf2e.batchAddItems("Valeros", ["longsword", "chain mail", "backpack"])
 */
pf2e.batchAddItems = async function(actorName, itemNames) {
  const results = [];
  for (const itemName of itemNames) {
    try {
      const item = await pf2e.addItem(actorName, itemName);
      results.push({ name: itemName, status: 'success', item: item.name });
    } catch (e) {
      results.push({ name: itemName, status: 'error', error: e.message });
    }
  }
  console.table(results);
  return results;
};

/**
 * Batch add multiple spells to an actor
 * @example await pf2e.batchAddSpells("Ezren", ["magic missile", "fireball", "haste"], "Arcane")
 */
pf2e.batchAddSpells = async function(actorName, spellNames, entryHint = null) {
  const results = [];
  for (const spellName of spellNames) {
    try {
      const spell = await pf2e.addSpell(actorName, spellName, entryHint);
      results.push({ name: spellName, status: 'success', spell: spell.name });
    } catch (e) {
      results.push({ name: spellName, status: 'error', error: e.message });
    }
  }
  console.table(results);
  return results;
};

/**
 * Quick setup for an occultist alchemist NPC
 * @example await pf2e.createOccultistAlchemist("Shadow Brewer", 5)
 */
pf2e.createOccultistAlchemist = async function(name, level = 5) {
  console.log(`Creating ${name} - Level ${level} Occultist/Alchemist...`);
  
  // Create the NPC
  const actor = await pf2e.createNPC(name, level);
  
  // Typical alchemist items
  const alchemistItems = [
    "alchemist's tools",
    "formula book",
    "bandolier",
    "lesser alchemist's fire",
    "lesser acid flask", 
    "minor elixir of life",
    "dagger"
  ];
  
  console.log('Adding alchemist items...');
  await pf2e.batchAddItems(name, alchemistItems);
  
  console.log(`\n✓ Created ${name}!`);
  console.log(`Note: Add a spellcasting entry manually, then use:`);
  console.log(`  await pf2e.batchAddSpells("${name}", ["phantom pain", "fear", "paranoia"], "Occult")`);
  
  return actor;
};

// Show help
console.log(`
╔═══════════════════════════════════════════════════════════════╗
║           PF2e Batch Commands Loaded!                         ║
╠═══════════════════════════════════════════════════════════════╣
║ Available commands:                                           ║
║                                                               ║
║   pf2e.search("term")           - Search items                ║
║   pf2e.searchSpells("term")     - Search spells               ║
║   pf2e.addItem("Actor", "item") - Add item to actor           ║
║   pf2e.addSpell("Actor", "spell", "Entry") - Add spell        ║
║   pf2e.createNPC("Name", level) - Create NPC                  ║
║   pf2e.listActors()             - List all actors             ║
║   pf2e.batchAddItems("Actor", ["items"]) - Add many items     ║
║   pf2e.batchAddSpells("Actor", ["spells"]) - Add many spells  ║
║   pf2e.createOccultistAlchemist("Name", level) - Quick setup  ║
║                                                               ║
║ Example:                                                      ║
║   await pf2e.createOccultistAlchemist("Shadow Cultist", 5)    ║
╚═══════════════════════════════════════════════════════════════╝
`);

