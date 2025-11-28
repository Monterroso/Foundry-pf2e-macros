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
 * Get item from a specific compendium pack (supports partial matching)
 */
async function getCompendiumItem(packId, itemName, exactMatch = false) {
  const pack = game.packs.get(packId);
  if (!pack) {
    return { found: false, source: `Compendium: ${packId}`, error: 'Pack not found' };
  }
  
  const searchTerm = itemName.toLowerCase();
  const index = await pack.getIndex();
  
  let matches;
  if (exactMatch) {
    matches = index.filter(e => e.name.toLowerCase() === searchTerm);
  } else {
    matches = index.filter(e => e.name.toLowerCase().includes(searchTerm));
  }
  
  if (matches.length > 0) {
    // Sort by closest match
    matches.sort((a, b) => {
      const aExact = a.name.toLowerCase() === searchTerm;
      const bExact = b.name.toLowerCase() === searchTerm;
      if (aExact && !bExact) return -1;
      if (!aExact && bExact) return 1;
      return a.name.length - b.name.length;
    });
    
    // Return all matches as array
    return matches.map(entry => ({
      found: true,
      id: entry._id,
      name: entry.name,
      type: entry.type,
      source: `Compendium: ${pack.metadata.label}`,
      packId: packId,
      uuid: `Compendium.${packId}.Item.${entry._id}`
    }));
  }
  
  return { found: false, source: `Compendium: ${pack.metadata.label}` };
}

/**
 * Search all compendiums for an item (supports partial matching)
 */
async function searchAllCompendiums(itemName, exactMatch = false) {
  const results = [];
  const itemPacks = game.packs.filter(p => p.documentName === 'Item');
  const searchTerm = itemName.toLowerCase();
  
  for (const pack of itemPacks) {
    try {
      const index = await pack.getIndex();
      
      let matches;
      if (exactMatch) {
        // Exact match (case-insensitive)
        matches = index.filter(e => e.name.toLowerCase() === searchTerm);
      } else {
        // Partial/contains match (case-insensitive)
        matches = index.filter(e => e.name.toLowerCase().includes(searchTerm));
      }
      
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
  
  // Sort by closest match (exact matches first, then by name length)
  results.sort((a, b) => {
    const aExact = a.name.toLowerCase() === searchTerm;
    const bExact = b.name.toLowerCase() === searchTerm;
    if (aExact && !bExact) return -1;
    if (!aExact && bExact) return 1;
    return a.name.length - b.name.length; // Shorter names first
  });
  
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
            <option value="allCompendiums" selected>All Compendiums (Recommended)</option>
            <option value="specificCompendium">Specific Compendium</option>
            <option value="world">World Items</option>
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
          <input type="text" name="itemName" placeholder="Enter item name (e.g., longsword, fireball)...">
        </div>
        
        <div class="form-group">
          <label>
            <input type="checkbox" name="exactMatch" style="width:auto; margin-right:5px;">
            Exact match only
          </label>
        </div>
        
        <p style="font-size:11px; color:#888;">
          Searches by partial match by default. Check "Exact match" for precise name matching.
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
          const exactMatch = html.find('[name="exactMatch"]').is(':checked');
          
          if (!itemName) {
            ui.notifications.warn('Please enter an item name.');
            return;
          }
          
          ui.notifications.info(`Searching for "${itemName}"...`);
          
          let results;
          
          switch (searchLocation) {
            case 'world':
              results = getWorldItem(itemName);
              break;
            case 'allCompendiums':
              results = await searchAllCompendiums(itemName, exactMatch);
              break;
            case 'specificCompendium':
              const packId = html.find('[name="compendiumId"]').val();
              results = await getCompendiumItem(packId, itemName, exactMatch);
              break;
            case 'actor':
              const actorName = html.find('[name="actorName"]').val();
              results = getActorItem(actorName, itemName);
              break;
          }
          
          // Flatten if we got an array from specific compendium search
          if (Array.isArray(results) && results.length > 0 && Array.isArray(results[0])) {
            results = results.flat();
          }
          
          displayResults(results, itemName);
          
          // If single result found, copy UUID to clipboard (more useful than just ID)
          if (!Array.isArray(results) && results.found) {
            await copyToClipboard(results.uuid);
          } else if (Array.isArray(results) && results.length === 1) {
            await copyToClipboard(results[0].uuid);
          } else if (Array.isArray(results) && results.length > 1) {
            ui.notifications.info(`Found ${results.length} matches. Check chat for details.`);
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

