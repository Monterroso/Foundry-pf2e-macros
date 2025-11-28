/**
 * Foundry VTT v13 - Get Item ID Script
 * For Pathfinder Second Edition (PF2e) System v7.7.4+
 * 
 * This macro retrieves the ID of items from:
 * - World items (items in the Items Directory)
 * - Compendium items (items in compendium packs)
 * - Actor inventory items (items on character sheets)
 * 
 * Usage: Run this macro and select the source and item name.
 * 
 * Common PF2e Item Types: weapon, armor, equipment, consumable, treasure,
 * backpack, spell, feat, action, ancestry, background, class, heritage, effect, condition
 */

/**
 * Get item from World Items Directory
 */
function getWorldItem(itemName) {
  const item = game.items.find(i => i.name.toLowerCase() === itemName.toLowerCase());
  
  if (item) {
    return {
      found: true,
      id: item.id,
      name: item.name,
      type: item.type,
      source: 'World Items',
      uuid: item.uuid,
      item: item
    };
  }
  
  return { found: false, source: 'World Items' };
}

/**
 * Get item from a specific compendium pack
 */
async function getCompendiumItem(packId, itemName) {
  const pack = game.packs.get(packId);
  if (!pack) {
    return { found: false, source: `Compendium: ${packId}`, error: 'Pack not found' };
  }
  
  // Get the index
  const index = await pack.getIndex();
  const entry = index.find(e => e.name.toLowerCase() === itemName.toLowerCase());
  
  if (entry) {
    return {
      found: true,
      id: entry._id,
      name: entry.name,
      type: entry.type,
      source: `Compendium: ${pack.metadata.label}`,
      packId: packId,
      uuid: `Compendium.${packId}.Item.${entry._id}`
    };
  }
  
  return { found: false, source: `Compendium: ${pack.metadata.label}` };
}

/**
 * Search all compendiums for an item
 */
async function searchAllCompendiums(itemName) {
  const results = [];
  const itemPacks = game.packs.filter(p => p.documentName === 'Item');
  
  for (const pack of itemPacks) {
    try {
      const index = await pack.getIndex();
      const matches = index.filter(e => e.name.toLowerCase() === itemName.toLowerCase());
      
      for (const entry of matches) {
        results.push({
          found: true,
          id: entry._id,
          name: entry.name,
          type: entry.type,
          source: `Compendium: ${pack.metadata.label}`,
          packId: pack.collection,
          uuid: `Compendium.${pack.collection}.Item.${entry._id}`
        });
      }
    } catch (error) {
      console.warn(`Error searching pack ${pack.collection}:`, error);
    }
  }
  
  return results;
}

/**
 * Get item from an actor's inventory
 */
function getActorItem(actorName, itemName) {
  const actor = game.actors.find(a => a.name.toLowerCase() === actorName.toLowerCase());
  
  if (!actor) {
    return { found: false, source: `Actor: ${actorName}`, error: 'Actor not found' };
  }
  
  const item = actor.items.find(i => i.name.toLowerCase() === itemName.toLowerCase());
  
  if (item) {
    return {
      found: true,
      id: item.id,
      name: item.name,
      type: item.type,
      source: `Actor: ${actor.name}`,
      actorId: actor.id,
      uuid: item.uuid,
      item: item
    };
  }
  
  return { found: false, source: `Actor: ${actor.name}` };
}

/**
 * Format result for display
 */
function formatResult(result) {
  if (!result.found) {
    return `<p style="color:#f44;">Item not found in ${result.source}${result.error ? ` (${result.error})` : ''}</p>`;
  }
  
  return `
    <div style="background:#222; padding:10px; border-radius:4px; margin:5px 0;">
      <p><strong>Name:</strong> ${result.name}</p>
      <p><strong>Type:</strong> ${result.type}</p>
      <p><strong>Source:</strong> ${result.source}</p>
      <p><strong>ID:</strong> <code style="background:#333; padding:2px 6px; border-radius:3px; user-select:all;">${result.id}</code></p>
      <p><strong>UUID:</strong> <code style="background:#333; padding:2px 6px; border-radius:3px; font-size:10px; user-select:all;">${result.uuid}</code></p>
      ${result.packId ? `<p><strong>Pack ID:</strong> <code style="background:#333; padding:2px 6px; border-radius:3px;">${result.packId}</code></p>` : ''}
    </div>
  `;
}

/**
 * Copy text to clipboard
 */
async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    ui.notifications.info(`Copied to clipboard: ${text}`);
  } catch (error) {
    console.error('Failed to copy:', error);
    ui.notifications.warn('Failed to copy to clipboard');
  }
}

/**
 * Display results in chat
 */
function displayResults(results, searchTerm) {
  let html = `<h3>Item ID Lookup: "${searchTerm}"</h3>`;
  
  if (Array.isArray(results)) {
    if (results.length === 0) {
      html += '<p style="color:#f44;">No items found with that name.</p>';
    } else {
      html += `<p>Found ${results.length} item(s):</p>`;
      results.forEach(r => html += formatResult(r));
    }
  } else {
    html += formatResult(results);
  }
  
  ChatMessage.create({
    user: game.user.id,
    content: html,
    whisper: [game.user.id]
  });
  
  // Also log to console
  console.log('=== Item ID Lookup Results ===');
  console.log('Search term:', searchTerm);
  if (Array.isArray(results)) {
    results.forEach(r => {
      if (r.found) {
        console.log(`Found: ${r.name} | ID: ${r.id} | UUID: ${r.uuid} | Source: ${r.source}`);
      }
    });
  } else if (results.found) {
    console.log(`Found: ${results.name} | ID: ${results.id} | UUID: ${results.uuid} | Source: ${results.source}`);
  }
}

/**
 * Build list of available compendiums for dropdown
 */
function getCompendiumOptions() {
  const packs = game.packs.filter(p => p.documentName === 'Item');
  return packs.map(p => `<option value="${p.collection}">${p.metadata.label}</option>`).join('');
}

/**
 * Build list of actors for dropdown
 */
function getActorOptions() {
  return game.actors.map(a => `<option value="${a.name}">${a.name}</option>`).join('');
}

/**
 * Show the search dialog
 */
function showGetIdDialog() {
  const compendiumOptions = getCompendiumOptions();
  const actorOptions = getActorOptions();
  
  new Dialog({
    title: 'PF2e - Get Item ID',
    content: `
      <form>
        <div class="form-group">
          <label>Search Location:</label>
          <select name="searchLocation" id="searchLocation">
            <option value="world">World Items</option>
            <option value="allCompendiums">All Compendiums</option>
            <option value="specificCompendium">Specific Compendium</option>
            <option value="actor">Actor Inventory</option>
          </select>
        </div>
        
        <div class="form-group" id="compendiumSelect" style="display:none;">
          <label>Select Compendium:</label>
          <select name="compendiumId">
            ${compendiumOptions}
          </select>
        </div>
        
        <div class="form-group" id="actorSelect" style="display:none;">
          <label>Select Actor:</label>
          <select name="actorName">
            ${actorOptions}
          </select>
        </div>
        
        <div class="form-group">
          <label>Item Name:</label>
          <input type="text" name="itemName" placeholder="Enter exact item name...">
        </div>
        
        <p style="font-size:11px; color:#888;">
          Note: Item name search is case-insensitive but must be an exact match.
        </p>
      </form>
      
      <script>
        document.getElementById('searchLocation').addEventListener('change', function(e) {
          document.getElementById('compendiumSelect').style.display = 
            e.target.value === 'specificCompendium' ? 'block' : 'none';
          document.getElementById('actorSelect').style.display = 
            e.target.value === 'actor' ? 'block' : 'none';
        });
      </script>
    `,
    buttons: {
      search: {
        icon: '<i class="fas fa-search"></i>',
        label: 'Get ID',
        callback: async (html) => {
          const searchLocation = html.find('[name="searchLocation"]').val();
          const itemName = html.find('[name="itemName"]').val().trim();
          
          if (!itemName) {
            ui.notifications.warn('Please enter an item name.');
            return;
          }
          
          let results;
          
          switch (searchLocation) {
            case 'world':
              results = getWorldItem(itemName);
              break;
            case 'allCompendiums':
              results = await searchAllCompendiums(itemName);
              break;
            case 'specificCompendium':
              const packId = html.find('[name="compendiumId"]').val();
              results = await getCompendiumItem(packId, itemName);
              break;
            case 'actor':
              const actorName = html.find('[name="actorName"]').val();
              results = getActorItem(actorName, itemName);
              break;
          }
          
          displayResults(results, itemName);
          
          // If single result found, copy ID to clipboard
          if (!Array.isArray(results) && results.found) {
            await copyToClipboard(results.id);
          } else if (Array.isArray(results) && results.length === 1) {
            await copyToClipboard(results[0].id);
          }
        }
      },
      cancel: {
        icon: '<i class="fas fa-times"></i>',
        label: 'Cancel'
      }
    },
    default: 'search',
    render: (html) => {
      // Set up change listener for search location dropdown
      html.find('[name="searchLocation"]').on('change', function() {
        html.find('#compendiumSelect').toggle(this.value === 'specificCompendium');
        html.find('#actorSelect').toggle(this.value === 'actor');
      });
    }
  }).render(true);
}

// Run the dialog
showGetIdDialog();

