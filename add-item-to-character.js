/**
 * Foundry VTT v13 - Add Item to Character Sheet Script
 * For Pathfinder Second Edition (PF2e) System v7.7.4+
 * 
 * This macro adds items to a character sheet (actor) by ID.
 * Supports items from:
 * - World Items Directory
 * - Compendium Packs (pf2e.equipment-srd, pf2e.spells-srd, etc.)
 * - Using UUID directly
 * 
 * Usage: Run this macro, select the character, enter item ID(s), and add them.
 * 
 * Common PF2e Compendiums:
 * - pf2e.equipment-srd (weapons, armor, equipment)
 * - pf2e.spells-srd (spells)
 * - pf2e.feats-srd (feats)
 * - pf2e.actionspf2e (actions)
 */

/**
 * Get an item from the World Items Directory by ID
 */
function getWorldItemById(itemId) {
  return game.items.get(itemId);
}

/**
 * Get an item from a compendium by pack ID and item ID
 */
async function getCompendiumItemById(packId, itemId) {
  const pack = game.packs.get(packId);
  if (!pack) {
    throw new Error(`Compendium pack "${packId}" not found.`);
  }
  
  const item = await pack.getDocument(itemId);
  if (!item) {
    throw new Error(`Item with ID "${itemId}" not found in pack "${packId}".`);
  }
  
  return item;
}

/**
 * Get an item by UUID (most flexible method)
 * UUID format examples:
 * - World item: Item.ABC123xyz
 * - Compendium: Compendium.dnd5e.items.Item.ABC123xyz
 * - Actor item: Actor.DEF456.Item.ABC123xyz
 */
async function getItemByUUID(uuid) {
  const item = await fromUuid(uuid);
  if (!item) {
    throw new Error(`Item with UUID "${uuid}" not found.`);
  }
  return item;
}

/**
 * Add a single item to an actor
 */
async function addItemToActor(actor, item, quantity = 1) {
  // Get item data as a plain object
  const itemData = item.toObject();
  
  // Optionally set quantity if the system supports it
  if (itemData.system?.quantity !== undefined) {
    itemData.system.quantity = quantity;
  }
  
  // Remove the _id so Foundry generates a new one for the embedded document
  delete itemData._id;
  
  // Create the item on the actor
  const created = await actor.createEmbeddedDocuments('Item', [itemData]);
  
  return created[0];
}

/**
 * Add multiple items to an actor by IDs
 */
async function addItemsToActor(actor, items) {
  const itemDataArray = items.map(item => {
    const data = item.toObject();
    delete data._id;
    return data;
  });
  
  const created = await actor.createEmbeddedDocuments('Item', itemDataArray);
  return created;
}

/**
 * Parse item reference string to determine source type
 * Supports formats:
 * - Just ID: "ABC123xyz" (assumes world item)
 * - Pack.ID: "dnd5e.items.ABC123xyz"
 * - Full UUID: "Compendium.dnd5e.items.Item.ABC123xyz"
 */
function parseItemReference(ref) {
  ref = ref.trim();
  
  // Check if it's a full UUID
  if (ref.startsWith('Compendium.') || ref.startsWith('Item.') || ref.startsWith('Actor.')) {
    return { type: 'uuid', value: ref };
  }
  
  // Check if it contains a dot (pack.itemId format)
  if (ref.includes('.')) {
    const lastDotIndex = ref.lastIndexOf('.');
    const packId = ref.substring(0, lastDotIndex);
    const itemId = ref.substring(lastDotIndex + 1);
    return { type: 'compendium', packId, itemId };
  }
  
  // Assume it's a world item ID
  return { type: 'world', itemId: ref };
}

/**
 * Resolve an item reference to an actual item
 */
async function resolveItemReference(ref) {
  const parsed = parseItemReference(ref);
  
  switch (parsed.type) {
    case 'uuid':
      return await getItemByUUID(parsed.value);
    case 'compendium':
      return await getCompendiumItemById(parsed.packId, parsed.itemId);
    case 'world':
      const item = getWorldItemById(parsed.itemId);
      if (!item) {
        throw new Error(`World item with ID "${parsed.itemId}" not found.`);
      }
      return item;
  }
}

/**
 * Build list of actors for dropdown
 */
function getActorOptions() {
  return game.actors
    .filter(a => a.hasPlayerOwner || game.user.isGM)
    .map(a => `<option value="${a.id}">${a.name} (${a.type})</option>`)
    .join('');
}

/**
 * Build list of compendiums for dropdown
 */
function getCompendiumOptions() {
  const packs = game.packs.filter(p => p.documentName === 'Item');
  return packs.map(p => `<option value="${p.collection}">${p.metadata.label}</option>`).join('');
}

/**
 * Format success message
 */
function formatSuccessMessage(actorName, addedItems) {
  let html = `<h3>Items Added to ${actorName}</h3>`;
  html += '<ul>';
  
  for (const item of addedItems) {
    html += `<li><img src="${item.img || 'icons/svg/item-bag.svg'}" width="20" height="20" style="vertical-align:middle;"> ${item.name} (${item.type})</li>`;
  }
  
  html += '</ul>';
  return html;
}

/**
 * Show the main dialog
 */
function showAddItemDialog() {
  const actorOptions = getActorOptions();
  const compendiumOptions = getCompendiumOptions();
  
  if (!actorOptions) {
    ui.notifications.warn('No actors available to add items to.');
    return;
  }
  
  new Dialog({
    title: 'PF2e - Add Item to Character',
    content: `
      <form>
        <div class="form-group">
          <label>Select Character:</label>
          <select name="actorId">
            ${actorOptions}
          </select>
        </div>
        
        <div class="form-group">
          <label>Item Source:</label>
          <select name="itemSource" id="itemSource">
            <option value="auto">Auto-Detect (Recommended)</option>
            <option value="world">World Items (by ID)</option>
            <option value="compendium">Compendium (by Pack + ID)</option>
            <option value="uuid">UUID (Full Reference)</option>
          </select>
        </div>
        
        <div class="form-group" id="compendiumSelectGroup" style="display:none;">
          <label>Select Compendium:</label>
          <select name="compendiumId">
            ${compendiumOptions}
          </select>
        </div>
        
        <div class="form-group">
          <label id="itemIdLabel">Item ID(s):</label>
          <textarea name="itemIds" rows="4" placeholder="Enter item ID(s) or UUID(s), one per line...
Examples:
Compendium.pf2e.equipment-srd.Item.gWr4q4HiyGhETA8H
ABC123xyz"></textarea>
        </div>
        
        <div class="form-group">
          <label>Quantity (per item):</label>
          <input type="number" name="quantity" value="1" min="1" style="width:60px;">
        </div>
        
        <p style="font-size:11px; color:#888;">
          <strong>Tips:</strong><br>
          • <strong>Auto-Detect</strong>: Automatically figures out the format (recommended!)<br>
          • World Items: Use the item ID from the Items Directory<br>
          • Compendium: Select pack (e.g., pf2e.equipment-srd) and enter item ID<br>
          • UUID: Use full UUID like "Compendium.pf2e.equipment-srd.Item.ABC123"<br>
          • Enter multiple IDs (one per line) to add multiple items
        </p>
      </form>
    `,
    buttons: {
      add: {
        icon: '<i class="fas fa-plus"></i>',
        label: 'Add Items',
        callback: async (html) => {
          const actorId = html.find('[name="actorId"]').val();
          const itemSource = html.find('[name="itemSource"]').val();
          const compendiumId = html.find('[name="compendiumId"]').val();
          const itemIdsRaw = html.find('[name="itemIds"]').val().trim();
          const quantity = parseInt(html.find('[name="quantity"]').val()) || 1;
          
          if (!itemIdsRaw) {
            ui.notifications.warn('Please enter at least one item ID.');
            return;
          }
          
          const actor = game.actors.get(actorId);
          if (!actor) {
            ui.notifications.error('Selected actor not found.');
            return;
          }
          
          // Parse item IDs (one per line, ignore empty lines)
          const itemIds = itemIdsRaw.split('\n')
            .map(id => id.trim())
            .filter(id => id.length > 0);
          
          const addedItems = [];
          const errors = [];
          
          // Process each item ID
          for (const itemId of itemIds) {
            try {
              let item;
              let effectiveSource = itemSource;
              
              // Auto-detect format if set to auto
              if (itemSource === 'auto') {
                if (itemId.startsWith('Compendium.') || itemId.startsWith('Item.') || itemId.startsWith('Actor.')) {
                  effectiveSource = 'uuid';
                } else if (itemId.includes('.')) {
                  effectiveSource = 'uuid'; // Treat pack.id format as UUID-resolvable
                } else {
                  // Try world item first, fall back to error
                  effectiveSource = 'world';
                }
              }
              
              switch (effectiveSource) {
                case 'world':
                  item = getWorldItemById(itemId);
                  if (!item) throw new Error(`World item "${itemId}" not found. Try using full UUID format like "Compendium.pf2e.equipment-srd.Item.${itemId}"`);
                  break;
                  
                case 'compendium':
                  item = await getCompendiumItemById(compendiumId, itemId);
                  break;
                  
                case 'uuid':
                  item = await getItemByUUID(itemId);
                  break;
              }
              
              const created = await addItemToActor(actor, item, quantity);
              addedItems.push(created);
              
              console.log(`Added item "${item.name}" (ID: ${created.id}) to actor "${actor.name}"`);
              
            } catch (error) {
              console.error(`Failed to add item "${itemId}":`, error);
              errors.push(`${itemId}: ${error.message}`);
            }
          }
          
          // Show results
          if (addedItems.length > 0) {
            const message = formatSuccessMessage(actor.name, addedItems);
            ChatMessage.create({
              user: game.user.id,
              content: message,
              whisper: [game.user.id]
            });
            ui.notifications.info(`Added ${addedItems.length} item(s) to ${actor.name}`);
          }
          
          if (errors.length > 0) {
            ui.notifications.error(`Failed to add ${errors.length} item(s). Check console for details.`);
            console.error('Failed items:', errors);
          }
        }
      },
      cancel: {
        icon: '<i class="fas fa-times"></i>',
        label: 'Cancel'
      }
    },
    default: 'add',
    render: (html) => {
      // Set up change listener for item source dropdown
      html.find('[name="itemSource"]').on('change', function() {
        const source = this.value;
        html.find('#compendiumSelectGroup').toggle(source === 'compendium');
        
        // Update placeholder text based on source
        const placeholder = {
          'auto': 'Enter item ID(s) or UUID(s), one per line...\nExamples:\nCompendium.pf2e.equipment-srd.Item.ABC123\ngWr4q4HiyGhETA8H',
          'world': 'Enter item ID(s), one per line...\nExample:\nABC123xyz',
          'compendium': 'Enter item ID(s) from the selected compendium, one per line...',
          'uuid': 'Enter full UUID(s), one per line...\nExample:\nCompendium.pf2e.equipment-srd.Item.ABC123'
        };
        html.find('[name="itemIds"]').attr('placeholder', placeholder[source]);
      });
    }
  }).render(true);
}

// Run the dialog
showAddItemDialog();

